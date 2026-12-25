// models/transaction.model.js
const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

// A khata transaction: one money movement against a khata. `direction` scopes
// which side of the books it sits on (receive = owed TO the user, give = owed
// BY the user) and is what the dashboard/reports aggregate over. `status`
// drives /api/dues (pending vs settled).
const Transaction = sequelize.define("Transaction", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  khataId: { type: DataTypes.UUID, allowNull: true },
  customerId: { type: DataTypes.UUID, allowNull: true },
  direction: { type: DataTypes.ENUM("receive", "give"), defaultValue: "receive" },
  amount: { type: DataTypes.FLOAT, allowNull: false },
  note: { type: DataTypes.STRING, allowNull: true },
  paymentMethod: { type: DataTypes.STRING, allowNull: true },
  reference: { type: DataTypes.STRING, allowNull: true },
  date: { type: DataTypes.DATEONLY, allowNull: false, defaultValue: DataTypes.NOW },
  dueDate: { type: DataTypes.DATEONLY, allowNull: true },
  status: { type: DataTypes.ENUM("pending", "settled"), defaultValue: "pending" },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { tableName: "transactions" });

module.exports = Transaction;