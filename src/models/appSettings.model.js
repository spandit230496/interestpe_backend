// models/appSettings.model.js
// Per-user app settings for the Settings / Notification Settings screens.
const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const AppSettings = sequelize.define(
  "AppSettings",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false, unique: true },
    // Notification toggles (spec Notification Settings screen).
    notifyPaymentReceived: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    notifyUpcomingDue: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    notifyNewLoan: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    notifyInterestUpdate: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    notifyPaymentReminder: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    // App-level preferences (spec: "partial or full AppSettings JSON").
    defaultPaymentMethod: {
      type: DataTypes.ENUM("cash", "upi", "bank_transfer", "cheque", "other"),
      allowNull: false,
      defaultValue: "cash",
    },
    businessName: { type: DataTypes.STRING, allowNull: true },
    currencyCode: { type: DataTypes.STRING, allowNull: false, defaultValue: "INR" },
    reminderLeadDays: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 3 },
    createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  },
  { tableName: "app_settings" }
);

module.exports = AppSettings;
