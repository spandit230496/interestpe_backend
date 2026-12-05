// models/userSecurity.model.js
const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

// Per-user security settings that the original schema has nowhere to live.
// Kept in its own table (rather than new columns on User) so the existing
// user.model.js stays untouched.
const UserSecurity = sequelize.define("UserSecurity", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, unique: true },
  pinHash: { type: DataTypes.STRING, allowNull: true },
  pinSetAt: { type: DataTypes.DATE, allowNull: true },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
});

module.exports = UserSecurity;