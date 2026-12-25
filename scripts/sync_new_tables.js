// scripts/sync_new_tables.js
// One-off sync for the spec-aligned models. Connects to the reachable postgres
// (127.0.0.1) using the project .env credentials and creates/alters ONLY the
// tables this task added: loans, interest_records, notifications, app_settings,
// plus the customers.email column.
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
process.env.DB_HOST = "127.0.0.1";

const sequelize = require("../src/config/db");

const Loan = require("../src/models/loan.model");
const InterestRecord = require("../src/models/interestRecord.model");
const Notification = require("../src/models/notification.model");
const AppSettings = require("../src/models/appSettings.model");
const Customer = require("../src/models/customer.model");
const Transaction = require("../src/models/transaction.model");

(async () => {
  try {
    await sequelize.authenticate();
    console.log("Connected. Syncing new models...");
    // sync({ alter: true }) creates missing tables and adds missing columns.
    await sequelize.sync({ alter: true });
    console.log("Sync complete.");

    const [tables] = await sequelize.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name`
    );
    console.log("Tables now:", tables.map((t) => t.table_name).join(", "));

    const [cols] = await sequelize.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name='Customers' ORDER BY ordinal_position`
    );
    console.log("Customers columns:", cols.map((c) => c.column_name).join(", "));

    await sequelize.close();
  } catch (err) {
    console.error("Sync failed:", err.message);
    await sequelize.close();
    process.exit(1);
  }
})();
