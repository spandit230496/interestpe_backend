// models/Khata.js
const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

// A khata is the per-direction relationship between the user and a customer:
// one khata row per (customer, direction) pair. Keeping khata separate from
// customer lets a single party hold both a receive and a give khata.
const Khata = sequelize.define("Khata", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  customerId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  direction: { type: DataTypes.ENUM("receive", "give"), defaultValue: "receive" },
  notes: { type: DataTypes.STRING, allowNull: true },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
});

module.exports = Khata;