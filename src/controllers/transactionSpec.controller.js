// controllers/transactionSpec.controller.js
// Spec-compliant transaction endpoints (Module E).
//
//   GET /api/transactions?search=&type=&customerId=&loanId=&from=&to=&sort=newest|oldest|highest&page=&limit=
//   GET /api/transactions/:transactionId
//
// Response uses the spec's TransactionRecord shape with INTEGER PAISE amounts
// and the type enum: money_given, principal_received, interest_received,
// combined_payment, loan_adjustment.
const { Op } = require("sequelize");
const Transaction = require("../models/transaction.model");
const Customer = require("../models/customer.model");
const Loan = require("../models/loan.model");
const { pagination, txFilter, searchWhere } = require("../utils/khataUtils");
const { ok, notFound, serverError, toPaise } = require("../utils/response");

const userIdOf = (req) => req.user.id;

function isoDate(d) {
  return d ? String(d).slice(0, 10) : null;
}

// Map a Transaction row's direction/status to the spec type enum.
function specType(t) {
  if (t.direction === "give") return "principal_received";
  if (t.direction === "receive") return "money_given";
  return "loan_adjustment";
}

function shapeTransaction(t, customerName, loanTitle) {
  return {
    id: t.id,
    type: specType(t),
    amountPaise: toPaise(t.amount),
    date: isoDate(t.date),
    customerId: t.customerId,
    loanId: t.khataId,
    customerName: customerName || "",
    loanTitle: loanTitle || "",
    note: t.note || "",
    paymentMethod: t.paymentMethod || "cash",
    reference: t.reference || "",
    status: t.status,
    createdAt: t.createdAt ? t.createdAt.toISOString() : null,
    updatedAt: t.updatedAt ? t.updatedAt.toISOString() : null,
  };
}

// GET /api/transactions
exports.listTransactions = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { page, limit, offset } = pagination(req.query, 20);
    const where = { userId };
    Object.assign(where, txFilter(req.query));

    // spec `type` param: money_given / principal_received / interest_received /
    // combined_payment / loan_adjustment.
    if (req.query.type) {
      if (req.query.type === "money_given") where.direction = "receive";
      else if (req.query.type === "principal_received") where.direction = "give";
      else if (req.query.type === "interest_received" || req.query.type === "combined_payment") {
        // interest/combined payments also reduce the receivable → give side.
        where.direction = "give";
      }
    }

    const search = searchWhere(["note"], req.query.search);
    if (Object.keys(search).length) {
      where[Op.and] = [where[Op.and], search].filter(Boolean);
    }

    const order =
      req.query.sort === "oldest"
        ? [["date", "ASC"], ["createdAt", "ASC"], ["id", "ASC"]]
        : req.query.sort === "highest"
          ? [["amount", "DESC"], ["date", "DESC"], ["id", "DESC"]]
          : [["date", "DESC"], ["createdAt", "DESC"], ["id", "DESC"]];

    const { rows, count } = await Transaction.findAndCountAll({ where, order, limit, offset });

    const items = await Promise.all(
      rows.map(async (t) => {
        const cust = t.customerId ? await Customer.findOne({ where: { id: t.customerId, userId } }) : null;
        const loan = t.khataId ? await Loan.findOne({ where: { id: t.khataId, userId } }) : null;
        return shapeTransaction(t, cust ? cust.name : "", loan ? loan.title : "");
      })
    );

    return ok(res, { items, pagination: { page, limit, total: count } });
  } catch (err) {
    return serverError(res, "Error fetching transactions", err);
  }
};

// GET /api/transactions/:transactionId
exports.getTransaction = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const tx = await Transaction.findOne({ where: { id: req.params.id, userId } });
    if (!tx) return notFound(res, "Transaction not found");

    const customer = tx.customerId ? await Customer.findOne({ where: { id: tx.customerId, userId } }) : null;
    const loan = tx.khataId ? await Loan.findOne({ where: { id: tx.khataId, userId } }) : null;

    return ok(res, {
      transaction: shapeTransaction(tx, customer ? customer.name : "", loan ? loan.title : ""),
      customer: customer ? { id: customer.id, name: customer.name, mobile: customer.phone } : null,
      loan: loan ? { id: loan.id, title: loan.title, status: loan.status } : null,
    });
  } catch (err) {
    return serverError(res, "Error fetching transaction", err);
  }
};

module.exports = exports;
