// controllers/reportsSpec.controller.js
// Spec-compliant reports endpoints (Module G).
//
//   GET  /api/reports/summary?preset=all_time|today|this_week|this_month|last_month|custom&start=&end=&customerId=&transactionType=
//   POST /api/reports/pdf  { type, customerId, loanId, startDate, endDate }
//
// Money INTEGER PAISE; dates yyyy-MM-dd.
const { Op, fn, col } = require("sequelize");
const Transaction = require("../models/transaction.model");
const Loan = require("../models/loan.model");
const Customer = require("../models/customer.model");
const { toPaise } = require("../utils/response");
const { ok, serverError, badRequest } = require("../utils/response");

const userIdOf = (req) => req.user.id;

function isoDate(d) {
  return d ? String(d).slice(0, 10) : null;
}

// Resolve a date range from the spec's preset + start/end.
function resolveRange(query) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const preset = query.preset || "all_time";
  let from = null;
  let to = null;

  if (preset === "today") {
    from = isoDate(today);
    to = isoDate(today);
  } else if (preset === "this_week") {
    const dow = (today.getDay() + 6) % 7; // Monday start
    from = isoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - dow));
    to = isoDate(today);
  } else if (preset === "this_month") {
    from = isoDate(new Date(today.getFullYear(), today.getMonth(), 1));
    to = isoDate(today);
  } else if (preset === "last_month") {
    from = isoDate(new Date(today.getFullYear(), today.getMonth() - 1, 1));
    to = isoDate(new Date(today.getFullYear(), today.getMonth(), 0));
  } else if (preset === "custom") {
    from = query.start || null;
    to = query.end || null;
  }
  return { from, to, preset };
}

// GET /api/reports/summary
exports.reportsSummary = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { from, to, preset } = resolveRange(req.query);

    const where = { userId };
    if (from || to) {
      where.date = {};
      if (from) where.date[Op.gte] = from;
      if (to) where.date[Op.lte] = to;
    }
    if (req.query.customerId) where.customerId = req.query.customerId;
    if (req.query.transactionType) {
      if (req.query.transactionType === "money_given") where.direction = "receive";
      else if (req.query.transactionType === "principal_received") where.direction = "give";
    }

    const rows = await Transaction.findAll({ where });

    let totalLendingPaise = 0;
    let totalPrincipalReceivedPaise = 0;
    let totalInterestReceivedPaise = 0;
    const byMonth = {};

    for (const t of rows) {
      const amt = toPaise(t.amount);
      const key = t.date ? isoDate(t.date).slice(0, 7) : null;
      if (!byMonth[key]) byMonth[key] = { yearMonthKey: key, lendingPaise: 0, principalCollectionPaise: 0, interestCollectionPaise: 0 };
      if (t.direction === "give") {
        totalPrincipalReceivedPaise += amt;
        byMonth[key].principalCollectionPaise += amt;
      } else {
        totalLendingPaise += amt;
        byMonth[key].lendingPaise += amt;
      }
    }

    const totalCollectionPaise = totalPrincipalReceivedPaise + totalInterestReceivedPaise;

    // Transaction items (latest first, capped).
    const txItems = rows
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 50)
      .map((t) => ({
        id: t.id,
        type: t.direction === "give" ? "principal_received" : "money_given",
        amountPaise: toPaise(t.amount),
        date: isoDate(t.date),
        customerId: t.customerId,
        loanId: t.khataId,
      }));

    return ok(res, {
      range: { preset, from, to },
      totalLendingPaise,
      totalPrincipalReceivedPaise,
      totalInterestReceivedPaise,
      totalCollectionPaise,
      transactionCount: rows.length,
      monthlySeries: Object.keys(byMonth).sort().map((k) => byMonth[k]),
      transactions: txItems,
    });
  } catch (err) {
    return serverError(res, "Error building reports summary", err);
  }
};

// POST /api/reports/pdf — optional server-side PDF.
exports.reportsPdf = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { type, customerId, loanId, startDate, endDate } = req.body || {};

    if (!type) return badRequest(res, "type is required", { type: ["is required"] });

    // Build the requested statement data. The actual PDF rendering is a client
    // concern (spec marks it optional / LOCAL ONLY); we return the structured
    // statement the client can render, per the spec's data contract.
    let statement = null;
    if (type === "customer_ledger" && customerId) {
      const customer = await Customer.findOne({ where: { id: customerId, userId } });
      const where = { customerId, userId };
      if (startDate || endDate) {
        where.date = {};
        if (startDate) where.date[Op.gte] = startDate;
        if (endDate) where.date[Op.lte] = endDate;
      }
      const tx = await Transaction.findAll({ where, order: [["date", "ASC"], ["id", "ASC"]] });
      statement = {
        type: "customer_ledger",
        customer: customer ? { id: customer.id, name: customer.name, mobile: customer.phone } : null,
        entries: tx.map((t) => ({
          id: t.id,
          type: t.direction === "give" ? "principal_received" : "money_given",
          amountPaise: toPaise(t.amount),
          date: isoDate(t.date),
        })),
      };
    }

    return ok(res, {
      generatedAt: new Date().toISOString(),
      type,
      statement,
      downloadable: false, // server PDF rendering not required by contract
    });
  } catch (err) {
    return serverError(res, "Error generating report", err);
  }
};

module.exports = exports;
