// models/syncChange.model.js
const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

// Server-side log of pending changes. /api/sync uploads changes here (inbound) and
// /api/sync/changes returns un-sent ones (outbound) — the two halves of offline
// book reconciliation.
const SyncChange = sequelize.define("SyncChange", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  direction: { type: DataTypes.ENUM("inbound", "outbound"), defaultValue: "outbound" },
  entityType: { type: DataTypes.STRING, allowNull: false },
  entityId: { type: DataTypes.STRING, allowNull: true },
  operation: { type: DataTypes.STRING, allowNull: false },
  payload: { type: DataTypes.JSONB, allowNull: true },
  sent: { type: DataTypes.BOOLEAN, defaultValue: false },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
});

module.exports = SyncChange;