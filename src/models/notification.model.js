// models/notification.model.js
// App notification for the Notifications screen (spec Module H).
const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const Notification = sequelize.define(
  "Notification",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false },
    type: {
      type: DataTypes.ENUM(
        "payment_received",
        "upcoming_due",
        "new_loan",
        "interest_update",
        "payment_reminder"
      ),
      allowNull: false,
      defaultValue: "payment_received",
    },
    title: { type: DataTypes.STRING, allowNull: false },
    body: { type: DataTypes.TEXT, allowNull: true },
    // Optional links so the client can deep-link to a screen.
    customerId: { type: DataTypes.UUID, allowNull: true },
    loanId: { type: DataTypes.UUID, allowNull: true },
    amountPaise: { type: DataTypes.BIGINT, allowNull: true },
    isRead: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    readAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  },
  { tableName: "notifications" }
);

module.exports = Notification;
