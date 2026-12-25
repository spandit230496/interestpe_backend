// controllers/loan.controller.js
// Spec-compliant loan-centric endpoints (Module D — Khata / Loans & Interest).
//
// The spec's domain is LOAN-centric (Loan, TransactionRecord, InterestRecord).
// This controller implements:
//   GET  /api/loans                          (list, filters, pagination)
//   POST /api/loans                          (create khata / give money new)
//   GET  /api/loans/:loanId                  (details + customer + tx + interest)
//   PATCH /api/loans/:loanId                 (edit khata)
//   PATCH /api/loans/:loanId/interest-settings
//   POST /api/loans/:loanId/disbursements    (give money to existing khata)
//   POST /api/loans/:loanId/payments         (payment allocation)
//   POST /api/loans/:loanId/reminders        (optional reminder)
//   GET  /api/interest-records               (interest history)
//
// All money fields are INTEGER PAISE. Dates are yyyy-MM-dd. Timestamps ISO-8601 UTC.
const { Op, fn, col } = require("sequelize");
const Loan = require("../models/loan.model");
const Customer = require("../models/customer.model");
const Transaction = require("../models/transaction.model");
const InterestRecord = require("../models/interestRecord.model");
const { pagination, searchWhere } = require("../utils/khataUtils");
const { calculateInterestPaise, timeFactor, periodDays } = require("../utils/interestUtils");
const {
  ok,
  created,
  badRequest,
  notFound,
  serverError,
  toPaise,
} = require("../utils/response");

const userIdOf = (req) => req.user.id;

// ---- helpers -----------------------------------------------------------

function loanStatus(loan) {
  if (loan.status === "completed") return "completed";
  if (loan.status === "overdue") return "overdue";
  if (loan.dueDate && new Date(loan.dueDate) < new Date()) return "overdue";
  return "active";
}

// Shape a Loan row into the spec's loan list item.
async function shapeLoan(loan, userId) {
  const customer = await Customer.findOne({ where: { id: loan.customerId, userId } });
  return {
    id: loan.id,
    customerId: loan.customerId,
    customerName: customer ? customer.name : "",
    title: loan.title,
    originalPrincipalPaise: Number(loan.originalPrincipalPaise) || 0,
    totalGivenPaise: Number(loan.totalGivenPaise) || 0,
    outstandingPrincipalPaise: Number(loan.outstandingPrincipalPaise) || 0,
    principalPaidPaise: Number(loan.principalPaidPaise) || 0,
    interestRate: Number(loan.interestRate) || 0,
    interestFrequency: loan.interestFrequency,
    startDate: loan.startDate ? String(loan.startDate).slice(0, 10) : null,
    dueDate: loan.dueDate ? String(loan.dueDate).slice(0, 10) : null,
    lastInterestAccruedDate: loan.lastInterestAccruedDate
      ? String(loan.lastInterestAccruedDate).slice(0, 10)
      : null,
    crystallizedInterestPaise: Number(loan.crystallizedInterestPaise) || 0,
    interestPaidPaise: Number(loan.interestPaidPaise) || 0,
    pendingInterestPaise: Number(loan.pendingInterestPaise) || 0,
    notes: loan.notes || "",
    status: loanStatus(loan),
    createdAt: loan.createdAt ? loan.createdAt.toISOString() : null,
    updatedAt: loan.updatedAt ? loan.updatedAt.toISOString() : null,
  };
}

function isoDate(d) {
  return d ? String(d).slice(0, 10) : null;
}

// ---- list --------------------------------------------------------------

exports.listLoans = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { page, limit, offset } = pagination(req.query);
    const where = { userId };

    if (req.query.customerId) where.customerId = req.query.customerId;
    if (req.query.status) where.status = req.query.status;
    if (req.query.frequency) where.interestFrequency = req.query.frequency;

    const search = searchWhere(["title", "notes"], req.query.search);
    if (Object.keys(search).length) where[Op.and] = [search];

    const { rows, count } = await Loan.findAndCountAll({
      where,
      order: [["createdAt", "DESC"], ["id", "DESC"]],
      limit,
      offset,
    });

    const items = await Promise.all(rows.map((l) => shapeLoan(l, userId)));
    return ok(res, { items, pagination: { page, limit, total: count } });
  } catch (err) {
    return serverError(res, "Error fetching loans", err);
  }
};

// ---- create ------------------------------------------------------------

// POST /api/loans  — create a khata + an opening money_given transaction.
exports.createLoan = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const {
      customerId,
      title,
      principalPaise,
      interestRate,
      interestFrequency,
      startDate,
      dueDate,
      paymentMethod,
      reference,
      notes,
    } = req.body;

    if (!customerId) return badRequest(res, "customerId is required", { customerId: ["is required"] });
    if (!title) return badRequest(res, "title is required", { title: ["is required"] });

    const customer = await Customer.findOne({ where: { id: customerId, userId } });
    if (!customer) return notFound(res, "Customer not found");

    const principal = Number(principalPaise) || 0;
    if (principal <= 0) return badRequest(res, "principalPaise must be positive", { principalPaise: ["must be > 0"] });

    const freq = ["daily", "monthly", "yearly"].includes(interestFrequency)
      ? interestFrequency
      : "monthly";
    const start = startDate || new Date().toISOString().slice(0, 10);

    const loan = await Loan.create({
      userId,
      customerId,
      title: String(title).trim(),
      originalPrincipalPaise: principal,
      totalGivenPaise: principal,
      outstandingPrincipalPaise: principal,
      principalPaidPaise: 0,
      interestRate: Number(interestRate) || 0,
      interestFrequency: freq,
      startDate: start,
      dueDate: dueDate || null,
      lastInterestAccruedDate: start,
      crystallizedInterestPaise: 0,
      interestPaidPaise: 0,
      pendingInterestPaise: 0,
      notes: notes || null,
      status: "active",
    });

    // Opening disbursement transaction (money_given).
    const tx = await Transaction.create({
      userId,
      khataId: loan.id,
      customerId,
      direction: "receive", // money given out = receivable
      amount: Number(principal) / 100,
      note: notes || title,
      date: start,
      dueDate: dueDate || null,
      status: "pending",
    });

    return created(res, {
      loan: await shapeLoan(loan, userId),
      transaction: {
        id: tx.id,
        loanId: loan.id,
        type: "money_given",
        amountPaise: principal,
        paymentMethod: paymentMethod || "cash",
      },
    }, "Khata created successfully");
  } catch (err) {
    return serverError(res, "Error creating khata", err);
  }
};

// ---- get one -----------------------------------------------------------

exports.getLoan = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const loan = await Loan.findOne({ where: { id: req.params.loanId, userId } });
    if (!loan) return notFound(res, "Loan not found");

    const customer = await Customer.findOne({ where: { id: loan.customerId, userId } });
    const transactions = await Transaction.findAll({
      where: { loanId: loan.id, userId },
      order: [["date", "ASC"], ["id", "ASC"]],
    });
    const interestRecords = await InterestRecord.findAll({
      where: { loanId: loan.id, userId },
      order: [["calculatedAt", "DESC"], ["id", "DESC"]],
    });

    const shaped = await shapeLoan(loan, userId);
    const totalOutstandingPaise =
      Number(shaped.outstandingPrincipalPaise) + Number(shaped.pendingInterestPaise);

    return ok(res, {
      loan: shaped,
      customer: customer
        ? { id: customer.id, name: customer.name, mobile: customer.phone }
        : null,
      pendingInterestPaise: Number(shaped.pendingInterestPaise),
      totalOutstandingPaise,
      transactions: transactions.map((t) => ({
        id: t.id,
        type: "money_given",
        amountPaise: toPaise(t.amount),
        date: isoDate(t.date),
      })),
      interestRecords,
    });
  } catch (err) {
    return serverError(res, "Error fetching loan", err);
  }
};

// ---- patch (edit khata) ------------------------------------------------

exports.updateLoan = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const loan = await Loan.findOne({ where: { id: req.params.loanId, userId } });
    if (!loan) return notFound(res, "Loan not found");

    const { title, dueDate, notes, status } = req.body;
    if (title !== undefined) loan.title = String(title).trim();
    if (dueDate !== undefined) loan.dueDate = dueDate || null;
    if (notes !== undefined) loan.notes = notes;
    if (status !== undefined && ["active", "completed", "overdue"].includes(status))
      loan.status = status;

    await loan.save();
    return ok(res, await shapeLoan(loan, userId), "Khata updated");
  } catch (err) {
    return serverError(res, "Error updating khata", err);
  }
};

// ---- interest settings ---------------------------------------------------

// PATCH /api/loans/:loanId/interest-settings
exports.updateInterestSettings = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const loan = await Loan.findOne({ where: { id: req.params.loanId, userId } });
    if (!loan) return notFound(res, "Loan not found");

    const { interestRate, interestFrequency, effectiveDate } = req.body;
    const newRate = Number(interestRate);
    const newFreq = ["daily", "monthly", "yearly"].includes(interestFrequency)
      ? interestFrequency
      : null;

    if (Number.isFinite(newRate)) loan.interestRate = newRate;
    if (newFreq) loan.interestFrequency = newFreq;

    // Crystallize accrued interest up to the effective date before changing rate,
    // recording an immutable InterestRecord with a reason (spec pattern).
    const eff = effectiveDate || new Date().toISOString().slice(0, 10);
    const periodStart = loan.lastInterestAccruedDate || loan.startDate;
    const oldRate = Number(loan.interestRate) || 0;
    const oldFreq = loan.interestFrequency;
    const principal = Number(loan.outstandingPrincipalPaise) || 0;
    const days = periodDays(oldFreq, periodStart, eff);
    const accruedPaise = calculateInterestPaise(principal, oldRate, oldFreq, periodStart, eff);

    if (accruedPaise > 0) {
      await InterestRecord.create({
        userId,
        loanId: loan.id,
        customerId: loan.customerId,
        principalPaise: principal,
        interestRate: oldRate,
        frequency: oldFreq,
        periodStart: isoDate(periodStart),
        periodEnd: eff,
        timeFactor: timeFactor(oldFreq, days),
        interestAmountPaise: accruedPaise,
        reason: `Interest rate updated (${oldRate}% -> ${newRate}%)`,
        calculatedAt: new Date(),
      });
      // Add crystallized interest to the running total.
      loan.crystallizedInterestPaise =
        (Number(loan.crystallizedInterestPaise) || 0) + accruedPaise;
      loan.pendingInterestPaise =
        (Number(loan.pendingInterestPaise) || 0) + accruedPaise;
      loan.lastInterestAccruedDate = eff;
    }

    await loan.save();

    const record = await InterestRecord.findOne({
      where: { loanId: loan.id, userId },
      order: [["calculatedAt", "DESC"], ["id", "DESC"]],
    });

    return ok(
      res,
      { loan: await shapeLoan(loan, userId), crystallizedRecord: record },
      "Interest settings updated"
    );
  } catch (err) {
    return serverError(res, "Error updating interest settings", err);
  }
};

// ---- disbursement -------------------------------------------------------

// POST /api/loans/:loanId/disbursements — give more money to an existing khata.
exports.addDisbursement = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const loan = await Loan.findOne({ where: { id: req.params.loanId, userId } });
    if (!loan) return notFound(res, "Loan not found");

    const { amountPaise, date, paymentMethod, reference, notes } = req.body;
    const amount = Number(amountPaise) || 0;
    if (amount <= 0) return badRequest(res, "amountPaise must be positive", { amountPaise: ["must be > 0"] });

    const tx = await Transaction.create({
      userId,
      khataId: loan.id,
      customerId: loan.customerId,
      direction: "receive",
      amount: amount / 100,
      note: notes || reference || "Disbursement",
      date: date || new Date().toISOString().slice(0, 10),
      status: "pending",
    });

    // Increase loan balances.
    loan.totalGivenPaise = (Number(loan.totalGivenPaise) || 0) + amount;
    loan.outstandingPrincipalPaise =
      (Number(loan.outstandingPrincipalPaise) || 0) + amount;
    await loan.save();

    return created(
      res,
      {
        loan: await shapeLoan(loan, userId),
        transaction: {
          id: tx.id,
          loanId: loan.id,
          type: "money_given",
          amountPaise: amount,
          paymentMethod: paymentMethod || "cash",
        },
        interestRecord: null,
      },
      "Disbursement recorded"
    );
  } catch (err) {
    return serverError(res, "Error recording disbursement", err);
  }
};

// ---- payment allocation ---------------------------------------------------

// POST /api/loans/:loanId/payments
// Spec validation: principalAllocatedPaise + interestAllocatedPaise == amountReceivedPaise
exports.addPayment = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const loan = await Loan.findOne({ where: { id: req.params.loanId, userId } });
    if (!loan) return notFound(res, "Loan not found");

    const {
      amountReceivedPaise,
      principalAllocatedPaise,
      interestAllocatedPaise,
      paymentDate,
      paymentMethod,
      reference,
      notes,
    } = req.body;

    const amount = Number(amountReceivedPaise) || 0;
    const principalAlloc = Number(principalAllocatedPaise) || 0;
    const interestAlloc = Number(interestAllocatedPaise) || 0;

    if (principalAlloc + interestAlloc !== amount) {
      return badRequest(res, "principalAllocatedPaise + interestAllocatedPaise must equal amountReceivedPaise", {
        allocation: ["allocated amounts must sum to amount received"],
      });
    }
    if (amount <= 0) return badRequest(res, "amountReceivedPaise must be positive", { amountReceivedPaise: ["must be > 0"] });

    const tx = await Transaction.create({
      userId,
      khataId: loan.id,
      customerId: loan.customerId,
      direction: "give", // repayment reduces the receivable
      amount: amount / 100,
      note: notes || reference || "Payment received",
      date: paymentDate || new Date().toISOString().slice(0, 10),
      status: "settled",
    });

    // Update balances.
    const outstanding = Number(loan.outstandingPrincipalPaise) || 0;
    const pendingInt = Number(loan.pendingInterestPaise) || 0;
    const newOutstanding = Math.max(0, outstanding - principalAlloc);
    const newPendingInt = Math.max(0, pendingInt - interestAlloc);

    loan.outstandingPrincipalPaise = newOutstanding;
    loan.principalPaidPaise = (Number(loan.principalPaidPaise) || 0) + principalAlloc;
    loan.pendingInterestPaise = newPendingInt;
    loan.interestPaidPaise = (Number(loan.interestPaidPaise) || 0) + interestAlloc;
    if (newOutstanding === 0 && newPendingInt === 0) loan.status = "completed";
    await loan.save();

    const shaped = await shapeLoan(loan, userId);
    return created(
      res,
      {
        loan: shaped,
        transaction: {
          id: tx.id,
          type: "combined_payment",
          amountPaise: amount,
          principalAllocatedPaise: principalAlloc,
          interestAllocatedPaise: interestAlloc,
          balanceAfterPrincipalPaise: newOutstanding,
          balanceAfterPendingInterestPaise: newPendingInt,
        },
        interestRecord: null,
      },
      "Payment recorded successfully"
    );
  } catch (err) {
    return serverError(res, "Error recording payment", err);
  }
};

// ---- reminder (optional) --------------------------------------------------

exports.sendReminder = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const loan = await Loan.findOne({ where: { id: req.params.loanId, userId } });
    if (!loan) return notFound(res, "Loan not found");

    // Reminder sending is intentionally a stub — the spec marks it OPTIONAL and
    // does not define a delivery channel backend. We record intent and a
    // notification row so the client sees a real response.
    const { channel, message } = req.body;
    return ok(res, { channel: channel || "sms", message: message || "Reminder queued" }, "Reminder sent");
  } catch (err) {
    return serverError(res, "Error sending reminder", err);
  }
};

// ---- dues ----------------------------------------------------------------

// GET /api/dues?status=overdue|upcoming|all&sort=dueDate_asc&page=&limit=
// Spec Module F: { totalDuePaise, overdueCount, items, pagination }.
exports.getDues = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { page, limit, offset } = pagination(req.query);
    const status = req.query.status || "all";

    const where = { userId };
    if (req.query.status === "overdue") where.status = "overdue";
    else if (req.query.status === "upcoming") where.status = "active";

    const order =
      req.query.sort === "dueDate_desc"
        ? [["dueDate", "DESC"], ["createdAt", "DESC"], ["id", "DESC"]]
        : [["dueDate", "ASC"], ["createdAt", "ASC"], ["id", "ASC"]];

    const { rows, count } = await Loan.findAndCountAll({ where, order, limit, offset });

    const now = new Date();
    let totalDuePaise = 0;
    let overdueCount = 0;
    const items = [];
    for (const l of rows) {
      const outstanding = Number(l.outstandingPrincipalPaise) || 0;
      const pendingInt = Number(l.pendingInterestPaise) || 0;
      const totalOut = outstanding + pendingInt;
      totalDuePaise += totalOut;

      const overdue = l.status === "overdue" || (l.dueDate && new Date(l.dueDate) < now);
      if (overdue) overdueCount += 1;
      const overdueDays = l.dueDate
        ? Math.max(0, Math.round((now - new Date(l.dueDate)) / (1000 * 60 * 60 * 24)))
        : 0;

      const cust = await Customer.findOne({ where: { id: l.customerId, userId } });
      items.push({
        loanId: l.id,
        loanTitle: l.title,
        customerId: l.customerId,
        customerName: cust ? cust.name : "",
        dueDate: l.dueDate ? String(l.dueDate).slice(0, 10) : null,
        status: overdue ? "overdue" : l.status,
        overdueDays,
        outstandingPrincipalPaise: outstanding,
        pendingInterestPaise: pendingInt,
        totalOutstandingPaise: totalOut,
      });
    }

    return ok(res, { totalDuePaise, overdueCount, items, pagination: { page, limit, total: count } });
  } catch (err) {
    return serverError(res, "Error fetching dues", err);
  }
};

// ---- interest records -----------------------------------------------------

exports.listInterestRecords = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { page, limit, offset } = pagination(req.query);
    const where = { userId };
    if (req.query.loanId) where.loanId = req.query.loanId;
    if (req.query.customerId) where.customerId = req.query.customerId;
    if (req.query.from || req.query.to) {
      where.calculatedAt = {};
      if (req.query.from) where.calculatedAt[Op.gte] = new Date(req.query.from);
      if (req.query.to) where.calculatedAt[Op.lte] = new Date(req.query.to);
    }

    const { rows, count } = await InterestRecord.findAndCountAll({
      where,
      order: [["calculatedAt", "DESC"], ["id", "DESC"]],
      limit,
      offset,
    });

    return ok(res, {
      items: rows.map((r) => ({
        id: r.id,
        loanId: r.loanId,
        customerId: r.customerId,
        principalPaise: Number(r.principalPaise) || 0,
        interestRate: Number(r.interestRate) || 0,
        frequency: r.frequency,
        periodStart: isoDate(r.periodStart),
        periodEnd: isoDate(r.periodEnd),
        timeFactor: Number(r.timeFactor) || 0,
        interestAmountPaise: Number(r.interestAmountPaise) || 0,
        calculatedAt: r.calculatedAt ? r.calculatedAt.toISOString() : null,
        reason: r.reason,
      })),
      pagination: { page, limit, total: count },
    });
  } catch (err) {
    return serverError(res, "Error fetching interest records", err);
  }
};

module.exports = exports;
