require("dotenv").config();

const mongoose = require("mongoose");

const { createApp } = require("./app");
const connectDB = require("./config/db");

const PORT = process.env.PORT || 5000;
const NODE_ENV = process.env.NODE_ENV || "development";

// The Express app is built by app.js so tests can use it without a database or
// listener. This module keeps its original job: load .env, connect to MongoDB,
// listen on PORT, and exit non-zero if the database cannot be reached.
const app = createApp({ nodeEnv: NODE_ENV, clientUrl: process.env.CLIENT_URL || "" });

// How long a shutdown may wait for in-flight requests before forcing exit.
const SHUTDOWN_TIMEOUT_MS = 10000;

let server = null;
let shuttingDown = false;

async function start() {
  try {
    await connectDB();
    server = app.listen(PORT, () => {
      console.log(`MediSync2 API listening on port ${PORT} (${NODE_ENV})`);
    });
  } catch (err) {
    console.error("Failed to start the server:", err.message);
    process.exit(1);
  }
}

/**
 * Stops accepting new connections, waits for in-flight requests, then closes the
 * MongoDB connection and exits. Without this, a Render redeploy/restart kills the
 * process mid-request and leaves the driver connection to time out on its own.
 *
 * Safe to call more than once; a forced exit happens after SHUTDOWN_TIMEOUT_MS.
 */
function shutdown(signal = "SIGTERM") {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}. Shutting down gracefully...`);

  const finish = async (code) => {
    try {
      await mongoose.connection.close();
    } catch (err) {
      console.error("Error closing the MongoDB connection:", err.message);
    }
    process.exit(code);
  };

  if (!server) {
    // Never started listening (e.g. shutdown during startup).
    finish(0);
    return;
  }

  server.close(() => finish(0));

  setTimeout(() => {
    console.error("Shutdown timed out; closing remaining connections and exiting.");
    if (typeof server.closeAllConnections === "function") server.closeAllConnections();
    finish(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();
}

// Only start listening when run directly (`npm start`, `node server.js`).
// Requiring this module (tests, tooling) must not open a port or install signals.
if (require.main === module) {
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  start();
}

// Preserve the previous exports: the app instance, plus explicit control hooks.
module.exports = app;
module.exports.start = start;
module.exports.shutdown = shutdown;
module.exports.createApp = createApp;
