// controllers/khataApi.controller.js
const { Op, fn, col } = require("sequelize");
const Transaction = require("../models/transaction.model");
const {
  netBalance,
  totalsByDirection,
  txFilter,
  pagination,
} = require("../utils/khataUtils");
const { generatePdf } = require("../utils/pdf");

const userIdOf = (req) => req.user.id;

// Receivable (owed to user), payable (owed by user), net, plus pending counts.
exports.dashboardSummary = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const all = await Transaction.findAll({ where: { userId } });

    const pending = all.filter((t) => t.status === "pending");
    const pendingTotals = totalsByDirection(pending);

    return res.json({
      receivable: totalsByDirection(all, undefined).receive,
      payable: totalsByDirection(all, undefined).give,
      balance: netBalance(all),
      pendingReceivable: pendingTotals.receive,
      pendingPayable: pendingTotals.give,
      totalTransactions: all.length,
      pendingCount: pending.length,
      breakdown: {
        receive: totalsByDirection(all, undefined).receive,
        give: totalsByDirection(all, undefined).give,
        net: totalsByDirection(all, undefined).net,
      },
    });
  } catch (err) {
    console.error("Error building dashboard summary:", err);
    return res.status(500).json({ msg: "Error building dashboard summary" });
  }
};

// Pending dues with their due dates, oldest due first.
exports.getDues = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const where = { userId, status: "pending" };
    if (req.query.direction) where.direction = req.query.direction;

    const now = new Date();
    const dues = await Transaction.findAll({
      where,
      order: [
        [col("dueDate"), "ASC"],
        [col("date"), "ASC"],
        ["id", "ASC"],
      ],
    });

    const items = dues.map((t) => ({
      id: t.id,
      khataId: t.khataId,
      customerId: t.customerId,
      direction: t.direction,
      amount: Number(t.amount) || 0,
      note: t.note,
      date: t.date,
      dueDate: t.dueDate,
      overdue: t.dueDate ? new Date(t.dueDate) < now : false,
    }));

    const totals = totalsByDirection(dues, "pending");
    return res.json({ dues: items, totalDues: totals.net, count: items.length });
  } catch (err) {
    console.error("Error fetching dues:", err);
    return res.status(500).json({ msg: "Error fetching dues" });
  }
};

// Aggregate report for a date range (defaults to all time).
exports.reportsSummary = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const where = { userId };
    Object.assign(where, txFilter(req.query));

    const rows = await Transaction.findAll({
      where,
      attributes: [
        [col("direction"), "direction"],
        [col("status"), "status"],
        [fn("COUNT", col("id")), "count"],
        [fn("SUM", col("amount")), "sum"],
        [fn("AVG", col("amount")), "avg"],
        [fn("MIN", col("date")), "minDate"],
        [fn("MAX", col("date")), "maxDate"],
      ],
      group: ["direction", "status"],
      raw: true,
    });

    let receive = 0;
    let give = 0;
    let receiveCount = 0;
    let giveCount = 0;
    const byStatus = {};
    for (const r of rows) {
      const sum = Number(r.sum) || 0;
      const cnt = Number(r.count) || 0;
      if (r.direction === "give") {
        give += sum;
        giveCount += cnt;
      } else {
        receive += sum;
        receiveCount += cnt;
      }
      byStatus[r.status] = byStatus[r.status] || { receive: 0, give: 0, count: 0 };
      byStatus[r.status][r.direction] = sum;
      byStatus[r.status].count += cnt;
    }

    return res.json({
      range: { from: req.query.from || null, to: req.query.to || null },
      total: { receive, give, net: receive - give, count: receiveCount + giveCount },
      byDirection: { receive: { amount: receive, count: receiveCount },
                    give: { amount: give, count: giveCount } },
      byStatus,
    });
  } catch (err) {
    console.error("Error building reports summary:", err);
    return res.status(500).json({ msg: "Error building reports summary" });
  }
};

// Detailed transaction report (same filters as list, but report-shaped + totals).
exports.reportsTransactions = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const where = { userId };
    Object.assign(where, txFilter(req.query));

    const { rows, count } = await Transaction.findAndCountAll({
      where,
      order: [["date", "ASC"], ["id", "ASC"]],
      ...pagination(req.query, 200),
    });

    let running = 0;
    const lines = rows.map((t) => {
      const amt = Number(t.amount) || 0;
      const signed = t.direction === "give" ? -amt : amt;
      running += signed;
      return {
        id: t.id,
        date: t.date,
        khataId: t.khataId,
        customerId: t.customerId,
        direction: t.direction,
        amount: amt,
        note: t.note,
        dueDate: t.dueDate,
        status: t.status,
        balance: running,
      };
    });

    const totals = totalsByDirection(rows);
    return res.json({
      report: lines,
      total: { receive: totals.receive, give: totals.give, net: totals.net },
      count,
    });
  } catch (err) {
    console.error("Error building transaction report:", err);
    return res.status(500).json({ msg: "Error building transaction report" });
  }
};

// PDF statement export. Dependency-free PDF writer in ../utils/pdf.js because
// no PDF library is installed for this project.
exports.reportsExport = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const where = { userId };
    Object.assign(where, txFilter(req.query));

    const rows = await Transaction.findAll({
      where,
      order: [["date", "ASC"], ["id", "ASC"]],
      limit: 2000,
    });

    const totals = totalsByDirection(rows);
    const lines = [
      "Khata Book - Statement",
      `Range: ${req.query.from || "all"} to ${req.query.to || "all"}`,
      `Received (receivable): ${totals.receive.toFixed(2)}`,
      `Given (payable): ${totals.give.toFixed(2)}`,
      `Net balance: ${totals.net.toFixed(2)}`,
      `Transactions: ${rows.length}`,
      "",
      "Date          Direction  Amount      Note",
      "------------------------------------------------------------",
    ];
    for (const t of rows) {
      lines.push(
        `${String(t.date).slice(0, 10).padEnd(14)} ` +
          `${String(t.direction).padEnd(10)} ` +
          `${(Number(t.amount) || 0).toFixed(2).padStart(12)}  ` +
          `${(t.note || "").slice(0, 24)}`
      );
    }

    const pdf = generatePdf(lines);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="khata-statement-${new Date().toISOString().slice(0, 10)}.pdf"`
    );
    res.setHeader("Content-Length", pdf.length);
    return res.status(200).send(pdf);
  } catch (err) {
    console.error("Error exporting report:", err);
    return res.status(500).json({ msg: "Error exporting report" });
  }
};

// Interest calculator. Mirrors the existing calculationUtils convention: rate is
// a percentage PER MONTH, 30 days per month. No-op on inputs it cannot validate.
exports.calculateInterest = async (req, res) => {
  try {
    const { principal, rate, startDate, endDate } = req.body;
    const p = Number(principal);
    const r = Number(rate);
    if (!Number.isFinite(p) || p <= 0)
      return res.status(400).json({ msg: "principal must be a positive number" });
    if (!Number.isFinite(r) || r < 0)
      return res.status(400).json({ msg: "rate must be a non-negative percentage" });

    const start = startDate ? new Date(startDate) : new Date();
    const end = endDate ? new Date(endDate) : new Date();
    if (isNaN(start) || isNaN(end))
      return res.status(400).json({ msg: "Invalid start/end date" });

    const diffDays = Math.abs(Math.ceil((end - start) / (1000 * 60 * 60 * 24)));
    const months = diffDays / 30;
    const interest = p * (r / 100) * months;
    const monthly = p * (r / 100);

    return res.json({
      principal: p,
      ratePercent: r,
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
      days: diffDays,
      months: Number(months.toFixed(4)),
      interest: Number(interest.toFixed(2)),
      total: Number((p + interest).toFixed(2)),
      monthlyInterest: Number(monthly.toFixed(2)),
    });
  } catch (err) {
    console.error("Error calculating interest:", err);
    return res.status(500).json({ msg: "Error calculating interest" });
  }
};