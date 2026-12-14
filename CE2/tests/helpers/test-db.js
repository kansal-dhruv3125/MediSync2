/**
 * Isolated test database helpers.
 *
 * Every test run uses a fresh mongodb-memory-server instance: an ephemeral,
 * local-only MongoDB that is created and destroyed per run. Tests therefore
 * never read MONGODB_URI, never open a .env file and can never reach MongoDB
 * Atlas or any production data.
 */
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

let mongod = null;

/**
 * Starts the in-memory MongoDB and connects Mongoose to it.
 *
 * Set MONGOMS_SYSTEM_BINARY to an existing mongod executable to skip the
 * one-time binary download (useful offline / on restricted networks).
 */
async function startTestDb() {
  const binary = process.env.MONGOMS_SYSTEM_BINARY
    ? { systemBinary: process.env.MONGOMS_SYSTEM_BINARY }
    : undefined;

  mongod = await MongoMemoryServer.create(binary ? { binary } : {});

  const uri = mongod.getUri("medisync2_test");

  // Safety net: the suite must only ever talk to the in-memory instance.
  if (!uri.startsWith("mongodb://127.0.0.1:") && !uri.startsWith("mongodb://localhost:")) {
    throw new Error("Refusing to run tests against a non-local database.");
  }

  await mongoose.connect(uri);
  return uri;
}

async function stopTestDb() {
  await mongoose.disconnect();
  if (mongod) {
    await mongod.stop();
    mongod = null;
  }
}

/** Removes all documents so each test starts from a clean database. */
async function clearTestDb() {
  const collections = await mongoose.connection.db.collections();
  for (const collection of collections) {
    await collection.deleteMany({});
  }
}

module.exports = { startTestDb, stopTestDb, clearTestDb };
