// models/loan.model.js
// Loan (Khata) — the spec's loan-centric domain object.
// Money is stored as INTEGER PAISE (100 paise = ₹1), per the spec's convention.
const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const Loan = sequelize.define(
  "Loan",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false },
    customerId: { type: DataTypes.UUID, allowNull: false },
    title: { type: DataTypes.STRING, allowNull: false },
    // Integer paise throughout (spec: "All money fields use integer paise").
    originalPrincipalPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    totalGivenPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    outstandingPrincipalPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    principalPaidPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    // Rate is a percentage (e.g. 2.0 = 2% per period), frequency per spec enum.
    interestRate: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
    interestFrequency: {
      type: DataTypes.ENUM("daily", "monthly", "yearly"),
      allowNull: false,
      defaultValue: "monthly",
    },
    startDate: { type: DataTypes.DATEONLY, allowNull: false },
    dueDate: { type: DataTypes.DATEONLY, allowNull: true },
    lastInterestAccruedDate: { type: DataTypes.DATEONLY, allowNull: true },
    crystallizedInterestPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    interestPaidPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    pendingInterestPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    notes: { type: DataTypes.STRING, allowNull: true },
    status: {
      type: DataTypes.ENUM("active", "completed", "overdue"),
      allowNull: false,
      defaultValue: "active",
    },
    createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  },
  { tableName: "loans" }
);

module.exports = Loan;
