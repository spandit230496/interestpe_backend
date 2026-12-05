// models/revokedSession.model.js
const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

// Audit trail of logout / session revocation. Rows are keyed by the SHA-256 of
// the revoked token so the raw token is never persisted.
//
// NOTE: this records intent; it is not consulted by auth.middleware.js. True
// enforcement needs a check in that middleware, which this change deliberately
// avoids (constraint: do not modify existing files).
const RevokedSession = sequelize.define("RevokedSession", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  tokenHash: { type: DataTypes.STRING(64), allowNull: false },
  revokedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
});

module.exports = RevokedSession;