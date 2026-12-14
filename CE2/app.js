const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");

const routes = require("./routes");
const { notFoundHandler, errorHandler } = require("./middleware/errorMiddleware");

/**
 * Builds the Express application (middleware, routes, error handling) without
 * connecting to a database or opening a port.
 *
 * The app is created by a factory so tests can instantiate it under different
 * configurations (environment, allowed CORS origins) in the same process, and so
 * requiring this module never has side effects. server.js remains responsible for
 * dotenv, the database connection and the HTTP listener.
 *
 * @param {{ nodeEnv?: string, clientUrl?: string }} [options]
 * @returns {import("express").Express}
 */
function createApp(options = {}) {
  const NODE_ENV = options.nodeEnv !== undefined
    ? options.nodeEnv
    : process.env.NODE_ENV || "development";
  const CLIENT_URL = options.clientUrl !== undefined
    ? options.clientUrl
    : process.env.CLIENT_URL || "";

  const app = express();

  // Behind a single reverse proxy (Render, Heroku, nginx) the client IP arrives in
  // X-Forwarded-For. Without this, every request would look like it came from the
  // proxy and the per-IP rate limiter would throttle all users as one client.
  if (NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }

  // --- Security headers ---
  // helmet sets sane defaults (CSP, nosniff, frameguard, HSTS, referrer policy).
  app.use(helmet());
  app.disable("x-powered-by");

  // --- Core middleware ---
  app.use(express.json({ limit: "50kb" }));

  // Production: only browser origins listed in CLIENT_URL (comma-separated) are
  // allowed. Non-browser clients (Postman) send no Origin header and are allowed
  // so APIs stay testable. Development defaults to the local frontend.
  function buildAllowedOrigins() {
    return CLIENT_URL.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean);
  }

  const corsOptions = {
    origin(origin, callback) {
      // No Origin header => not a browser request (Postman, curl) => allow
      if (!origin) return callback(null, true);

      if (NODE_ENV !== "production" && buildAllowedOrigins().length === 0) {
        // Development without CLIENT_URL configured: allow any local origin
        return callback(null, true);
      }

      if (buildAllowedOrigins().includes(origin)) {
        return callback(null, true);
      }

      // Rejected origins get a 403 with a generic message so the server never
      // explains its CORS configuration to an unknown client.
      const err = new Error("Origin not allowed.");
      err.status = 403;
      return callback(err);
    },
  };
  app.use(cors(corsOptions));

  // --- Health and app info ---
  const READY_STATES = {
    0: { database: "disconnected", connected: false },
    1: { database: "connected", connected: true },
    2: { database: "connecting", connected: false },
    3: { database: "disconnecting", connected: false },
    99: { database: "uninitialized", connected: false },
  };

  function databaseStatus() {
    const state = READY_STATES[mongoose.connection.readyState];
    return state || READY_STATES[99];
  }

  app.get("/", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "Welcome to the MediSync2 API.",
      data: {
        name: "MediSync2 API",
        environment: NODE_ENV,
        endpoints: ["/api/health", "/api/auth", "/api/medications"],
      },
    });
  });

  app.get("/api/health", (_req, res) => {
    const db = databaseStatus();
    // The API is healthy when running; database connectivity is reported
    // separately so callers are never told the API is "database-ready" when
    // MongoDB is disconnected.
    res.status(200).json({
      success: true,
      message: db.connected ? "API is running and connected to the database." : "API is running, but MongoDB is not connected.",
      data: {
        status: "ok",
        server: "ok",
        environment: NODE_ENV,
        database: db.database,
        databaseConnected: db.connected,
        uptimeSeconds: Math.round(process.uptime()),
      },
    });
  });

  // --- API routes ---
  app.use("/api", routes);

  // --- 404 + centralized error handling (must be last) ---
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
