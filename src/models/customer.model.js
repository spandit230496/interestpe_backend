// models/Customer.js
const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

// A customer / party in the user's khata book. `direction` is the ledger scope
// ("receive" = money owed TO the user, "give" = money owed BY the user). The
// denormalised name/phone/address snapshot keeps the ledger readable even if the
// underlying party changes, and gives the /api/customers endpoints real data.
const Customer = sequelize.define("Customer", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  phone: { type: DataTypes.STRING, allowNull: true },
  email: { type: DataTypes.STRING, allowNull: true },
  address: { type: DataTypes.STRING, allowNull: true },
  direction: { type: DataTypes.ENUM("receive", "give"), defaultValue: "receive" },
  notes: { type: DataTypes.STRING, allowNull: true },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
});

module.exports = Customer;