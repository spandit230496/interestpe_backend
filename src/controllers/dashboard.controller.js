// controllers/dashboard.controller.js
// Spec-compliant dashboard endpoints (Module B) + recent activity.
//
//   GET /api/dashboard/summary?months=6
//   GET /api/dashboard/receivables
//   GET /api/dashboard/interest-summary?from=&to=
//   GET /api/activity?category=&page=&limit=
//
// Money is INTEGER PAISE. Dates yyyy-MM-dd, timestamps ISO-8601 UTC.
const { Op } = require("sequelize");
const Loan = require("../models/loan.model");
const Customer = require("../models/customer.model");
const Transaction = require("../models/transaction.model");
const InterestRecord = require("../models/interestRecord.model");
const { pagination } = require("../utils/khataUtils");
const { ok, serverError, toPaise } = require("../utils/response");

const userIdOf = (req) => req.user.id;

function isoDate(d) {
  return d ? String(d).slice(0, 10) : null;
}

function monthKey(dateStr) {
  if (!dateStr) return null;
  return String(dateStr).slice(0, 7); // yyyy-MM
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// GET /api/dashboard/summary?months=6
exports.dashboardSummary = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const months = Math.min(24, Math.max(1, parseInt(req.query.months, 10) || 6));

    const loans = await Loan.findAll({ where: { userId } });
    const customers = await Customer.findAll({ where: { userId } });
    const transactions = await Transaction.findAll({ where: { userId } });

    const totalMoneyGivenPaise = loans.reduce((s, l) => s + (Number(l.totalGivenPaise) || 0), 0);
    const totalPrincipalReceivedPaise = loans.reduce((s, l) => s + (Number(l.principalPaidPaise) || 0), 0);
    const outstandingPrincipalPaise = loans.reduce((s, l) => s + (Number(l.outstandingPrincipalPaise) || 0), 0);
    const totalInterestAccruedPaise = loans.reduce((s, l) => s + (Number(l.crystallizedInterestPaise) || 0), 0);
    const interestReceivedPaise = loans.reduce((s, l) => s + (Number(l.interestPaidPaise) || 0), 0);
    const pendingInterestPaise = loans.reduce((s, l) => s + (Number(l.pendingInterestPaise) || 0), 0);
    const totalReceivablePaise = outstandingPrincipalPaise + pendingInterestPaise;
    const totalCollectionPaise = totalPrincipalReceivedPaise + interestReceivedPaise;

    const activeLoansCount = loans.filter((l) => l.status === "active").length;
    const overdueLoansCount = loans.filter((l) => l.status === "overdue").length;
    const completedLoansCount = loans.filter((l) => l.status === "completed").length;

    // Monthly series (last `months` months) from transactions.
    const now = new Date();
    const monthlySeries = [];
    const cutoff = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
    const recentTx = transactions.filter((t) => t.date && new Date(t.date) >= cutoff);
    const byMonth = {};
    for (const t of recentTx) {
      const key = monthKey(t.date);
      if (!byMonth[key]) byMonth[key] = { lendingPaise: 0, principalCollectionPaise: 0, interestCollectionPaise: 0 };
      const amt = toPaise(t.amount);
      if (t.direction === "give") byMonth[key].principalCollectionPaise += amt;
      else byMonth[key].lendingPaise += amt;
    }
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      monthlySeries.push({
        monthLabel: MONTH_LABELS[d.getMonth()],
        yearMonthKey: key,
        lendingPaise: byMonth[key]?.lendingPaise || 0,
        principalCollectionPaise: byMonth[key]?.principalCollectionPaise || 0,
        interestCollectionPaise: byMonth[key]?.interestCollectionPaise || 0,
      });
    }

    const recentTransactions = transactions
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 10)
      .map((t) => ({
        id: t.id,
        type: t.direction === "give" ? "principal_received" : "money_given",
        amountPaise: toPaise(t.amount),
        date: isoDate(t.date),
      }));

    return ok(res, {
      totalMoneyGivenPaise,
      totalPrincipalReceivedPaise,
      outstandingPrincipalPaise,
      totalInterestAccruedPaise,
      interestReceivedPaise,
      pendingInterestPaise,
      totalReceivablePaise,
      totalCollectionPaise,
      activeLoansCount,
      overdueLoansCount,
      completedLoansCount,
      totalCustomersCount: customers.length,
      unreadNotificationsCount: 0,
      monthlySeries,
      recentTransactions,
    });
  } catch (err) {
    return serverError(res, "Error building dashboard summary", err);
  }
};

// GET /api/dashboard/receivables
exports.dashboardReceivables = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const loans = await Loan.findAll({ where: { userId } });

    const totalReceivablePaise = loans.reduce((s, l) => s + (Number(l.outstandingPrincipalPaise) || 0) + (Number(l.pendingInterestPaise) || 0), 0);
    const outstandingPrincipalPaise = loans.reduce((s, l) => s + (Number(l.outstandingPrincipalPaise) || 0), 0);
    const pendingInterestPaise = loans.reduce((s, l) => s + (Number(l.pendingInterestPaise) || 0), 0);

    const byCustomer = {};
    for (const l of loans) {
      if (!byCustomer[l.customerId]) {
        byCustomer[l.customerId] = {
          customerId: l.customerId,
          outstandingPrincipalPaise: 0,
          pendingInterestPaise: 0,
          activeLoanCount: 0,
          overdueLoanCount: 0,
        };
      }
      const c = byCustomer[l.customerId];
      c.outstandingPrincipalPaise += Number(l.outstandingPrincipalPaise) || 0;
      c.pendingInterestPaise += Number(l.pendingInterestPaise) || 0;
      if (l.status === "active") c.activeLoanCount += 1;
      if (l.status === "overdue") c.overdueLoanCount += 1;
    }

    const customerBreakdowns = [];
    for (const cid of Object.keys(byCustomer)) {
      const cust = await Customer.findOne({ where: { id: cid, userId } });
      const c = byCustomer[cid];
      customerBreakdowns.push({
        customerId: cid,
        customerName: cust ? cust.name : "",
        outstandingPrincipalPaise: c.outstandingPrincipalPaise,
        pendingInterestPaise: c.pendingInterestPaise,
        totalReceivablePaise: c.outstandingPrincipalPaise + c.pendingInterestPaise,
        activeLoanCount: c.activeLoanCount,
        overdueLoanCount: c.overdueLoanCount,
      });
    }
    customerBreakdowns.sort((a, b) => b.totalReceivablePaise - a.totalReceivablePaise);

    return ok(res, {
      totalReceivablePaise,
      outstandingPrincipalPaise,
      pendingInterestPaise,
      customerBreakdowns,
    });
  } catch (err) {
    return serverError(res, "Error building receivables", err);
  }
};

// GET /api/dashboard/interest-summary?from=&to=
exports.dashboardInterestSummary = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const loans = await Loan.findAll({ where: { userId } });

    let totalInterestAccruedPaise = 0;
    let interestReceivedPaise = 0;
    let pendingInterestPaise = 0;
    const byLoan = [];

    for (const l of loans) {
      const accrued = Number(l.crystallizedInterestPaise) || 0;
      const paid = Number(l.interestPaidPaise) || 0;
      const pending = Number(l.pendingInterestPaise) || 0;
      totalInterestAccruedPaise += accrued;
      interestReceivedPaise += paid;
      pendingInterestPaise += pending;

      const cust = await Customer.findOne({ where: { id: l.customerId, userId } });
      byLoan.push({
        loanId: l.id,
        loanTitle: l.title,
        customerId: l.customerId,
        customerName: cust ? cust.name : "",
        interestRate: Number(l.interestRate) || 0,
        interestFrequency: l.interestFrequency,
        accruedPaise: accrued,
        paidPaise: paid,
        pendingPaise: pending,
      });
    }

    // Monthly interest series from interest records.
    const records = await InterestRecord.findAll({ where: { userId } });
    const byMonth = {};
    for (const r of records) {
      const key = monthKey(r.calculatedAt);
      if (!key) continue;
      if (!byMonth[key]) byMonth[key] = { accruedPaise: 0, receivedPaise: 0 };
      byMonth[key].accruedPaise += Number(r.interestAmountPaise) || 0;
    }
    const monthlyInterestSeries = Object.keys(byMonth)
      .sort()
      .map((key) => {
        const [y, m] = key.split("-");
        return {
          yearMonthKey: key,
          monthLabel: MONTH_LABELS[parseInt(m, 10) - 1],
          accruedPaise: byMonth[key].accruedPaise,
          receivedPaise: byMonth[key].receivedPaise,
        };
      });

    return ok(res, {
      totalInterestAccruedPaise,
      interestReceivedPaise,
      pendingInterestPaise,
      monthlyInterestSeries,
      byLoan,
    });
  } catch (err) {
    return serverError(res, "Error building interest summary", err);
  }
};

// GET /api/activity?category=&page=&limit=
exports.activity = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { page, limit, offset } = pagination(req.query);
    const where = { userId };
    // category maps to transaction direction/type:
    //   all | given | received | loans | customers
    const category = req.query.category || "all";
    if (category === "given") where.direction = "receive";
    else if (category === "received") where.direction = "give";

    const { rows, count } = await Transaction.findAndCountAll({
      where,
      order: [["date", "DESC"], ["createdAt", "DESC"], ["id", "DESC"]],
      limit,
      offset,
    });

    const items = await Promise.all(
      rows.map(async (t) => {
        const cust = t.customerId ? await Customer.findOne({ where: { id: t.customerId, userId } }) : null;
        const loan = t.khataId ? await Loan.findOne({ where: { id: t.khataId, userId } }) : null;
        const isGiven = t.direction === "receive";
        return {
          id: t.id,
          category: isGiven ? "given" : "received",
          type: "money_given",
          title: `${isGiven ? "Given" : "Received"}${cust ? " to/from " + cust.name : ""}`,
          subtitle: [loan ? loan.title : null, t.note].filter(Boolean).join(" • ") || "",
          customerId: t.customerId,
          loanId: t.khataId,
          amountPaise: toPaise(t.amount),
          timestamp: t.createdAt ? t.createdAt.toISOString() : null,
        };
      })
    );

    return ok(res, { items, pagination: { page, limit, total: count } });
  } catch (err) {
    return serverError(res, "Error fetching activity", err);
  }
};

module.exports = exports;
