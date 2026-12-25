const express = require("express");
const cookieParser = require("cookie-parser");
const dotenv = require("dotenv");
const path = require("path");

// 🔥 Force dotenv to load from same folder as app.js
dotenv.config({ path: path.join(__dirname, ".env") });

console.log("Loaded .env from:", path.join(__dirname, ".env"));
console.log("DB_PASS:", typeof process.env.DB_PASS, process.env.DB_PASS);
console.log("DB_HOST:", process.env.DB_HOST);

const sequelize = require("./src/config/db");

const app = express();
app.use(express.json());
app.use(cookieParser());

// NOTE on ordering:
// 1. authExtra.routes is mounted BEFORE auth.routes on the same /api/auth prefix.
//    It uses per-route middleware (no blanket router.use) so it passes every
//    other /api/auth path through untouched, but it must win on
//    /reset-pin and /logout.
// 2. The khata-family routers use the exact top-level prefixes from the API
//    planning document, so /api/reports, /api/interests, /api/dashboard and
//    /api/dues each get their own mount rather than one shared prefix.
app.use("/api/auth", require("./src/routes/authExtra.routes"));
app.use("/api/auth", require("./src/routes/auth.routes"));
app.use("/api/contacts", require("./src/routes/contact.routes"));
app.use("/api/expenses", require("./src/routes/expense.routes"));
app.use("/api/users", require("./src/routes/user.routes"));

// Khata Book APIs
app.use("/api/customers", require("./src/routes/customer.routes"));
app.use("/api/khatas", require("./src/routes/khata.routes"));
app.use("/api/transactions", require("./src/routes/transaction.routes"));
// Doc contract: the /api/khata prefix carries the dashboard/dues/reports/interests
// endpoints (14-19). The split routers below are kept for backward compatibility.
app.use("/api/khata", require("./src/routes/khataApi.routes"));
app.use("/api/dashboard", require("./src/routes/dashboard.routes"));
app.use("/api/dues", require("./src/routes/dues.routes"));
app.use("/api/reports", require("./src/routes/reports.routes"));
app.use("/api/interests", require("./src/routes/interests.routes"));
app.use("/api/profile", require("./src/routes/profile.routes"));
app.use("/api/sync", require("./src/routes/sync.routes"));
app.use("/api/account", require("./src/routes/account.routes"));

// Spec-aligned endpoints (Module D loans & interest, Module H settings/notifications/backup).
app.use("/api/loans", require("./src/routes/loan.routes"));
app.use("/api/settings", require("./src/routes/settings.routes"));

// Spec top-level prefixes (Module B activity, Module F interest-records).
app.use("/api/activity", require("./src/routes/activity.routes"));
app.use("/api/interest-records", require("./src/routes/interestRecords.routes"));

// Spec top-level prefixes (Module H notifications, backup).
app.use("/api/notifications", require("./src/routes/notification.routes"));
app.use("/api/backup", require("./src/routes/backup.routes"));

app.get("/ping", (req, res) => {
  res.json("pong");
});

sequelize.sync({ alter: true }).then(() => {
  console.log("DB Synced");
  app.listen(process.env.PORT, () =>
    console.log(`Server running on port ${process.env.PORT}`)
  );
});
