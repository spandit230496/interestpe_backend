// models/interestRecord.model.js
// Immutable interest calculation record (spec: "Paginated list of immutable
// InterestCalculationRecord items"). Money is INTEGER PAISE.
const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const InterestRecord = sequelize.define(
  "InterestRecord",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false },
    loanId: { type: DataTypes.UUID, allowNull: false },
    customerId: { type: DataTypes.UUID, allowNull: true },
    principalPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    interestRate: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
    frequency: {
      type: DataTypes.ENUM("daily", "monthly", "yearly"),
      allowNull: false,
      defaultValue: "monthly",
    },
    periodStart: { type: DataTypes.DATEONLY, allowNull: true },
    periodEnd: { type: DataTypes.DATEONLY, allowNull: true },
    timeFactor: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 1 },
    interestAmountPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    reason: { type: DataTypes.STRING, allowNull: true },
    calculatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  },
  { tableName: "interest_records" }
);

module.exports = InterestRecord;
