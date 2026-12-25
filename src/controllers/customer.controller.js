// controllers/customer.controller.js
// Spec-compliant customer endpoints (Module C).
//
//   GET   /api/customers?search=&status=&sort=&page=&limit=
//   POST  /api/customers
//   GET   /api/customers/:customerId
//   PATCH /api/customers/:customerId
//   GET   /api/customers/:customerId/ledger?from=&to=
//
// Money is INTEGER PAISE. Dates yyyy-MM-dd; timestamps ISO-8601 UTC.
const { Op } = require("sequelize");
const Customer = require("../models/customer.model");
const Loan = require("../models/loan.model");
const Transaction = require("../models/transaction.model");
const { pagination, searchWhere } = require("../utils/khataUtils");
const { ok, created, badRequest, notFound, serverError, toPaise } = require("../utils/response");

const userIdOf = (req) => req.user.id;

function isoDate(d) {
  return d ? String(d).slice(0, 10) : null;
}

// Aggregate paise figures for a customer from their loans.
async function customerSummary(customerId, userId) {
  const loans = await Loan.findAll({ where: { customerId, userId } });
  let totalMoneyGivenPaise = 0;
  let principalReceivedPaise = 0;
  let outstandingPrincipalPaise = 0;
  let interestAccruedPaise = 0;
  let interestReceivedPaise = 0;
  let pendingInterestPaise = 0;
  let activeLoanCount = 0;
  let overdueLoanCount = 0;
  for (const l of loans) {
    totalMoneyGivenPaise += Number(l.totalGivenPaise) || 0;
    principalReceivedPaise += Number(l.principalPaidPaise) || 0;
    outstandingPrincipalPaise += Number(l.outstandingPrincipalPaise) || 0;
    interestAccruedPaise += Number(l.crystallizedInterestPaise) || 0;
    interestReceivedPaise += Number(l.interestPaidPaise) || 0;
    pendingInterestPaise += Number(l.pendingInterestPaise) || 0;
    if (l.status === "active") activeLoanCount += 1;
    if (l.status === "overdue") overdueLoanCount += 1;
  }
  const totalReceivablePaise = outstandingPrincipalPaise + pendingInterestPaise;
  return {
    totalMoneyGivenPaise,
    principalReceivedPaise,
    outstandingPrincipalPaise,
    interestAccruedPaise,
    interestReceivedPaise,
    pendingInterestPaise,
    totalReceivablePaise,
    activeLoanCount,
    overdueLoanCount,
  };
}

function shapeCustomer(c, summary) {
  return {
    id: c.id,
    name: c.name,
    mobile: c.phone || "",
    email: c.email || "",
    address: c.address || "",
    notes: c.notes || "",
    status: c.direction === "give" ? "active" : "active",
    totalMoneyGivenPaise: summary ? summary.totalMoneyGivenPaise : 0,
    principalReceivedPaise: summary ? summary.principalReceivedPaise : 0,
    outstandingPrincipalPaise: summary ? summary.outstandingPrincipalPaise : 0,
    interestAccruedPaise: summary ? summary.interestAccruedPaise : 0,
    interestReceivedPaise: summary ? summary.interestReceivedPaise : 0,
    pendingInterestPaise: summary ? summary.pendingInterestPaise : 0,
    totalReceivablePaise: summary ? summary.totalReceivablePaise : 0,
    activeLoanCount: summary ? summary.activeLoanCount : 0,
    overdueLoanCount: summary ? summary.overdueLoanCount : 0,
    createdAt: c.createdAt ? c.createdAt.toISOString() : null,
    updatedAt: c.updatedAt ? c.updatedAt.toISOString() : null,
  };
}

exports.listCustomers = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { page, limit, offset } = pagination(req.query);
    const where = { userId };
    if (req.query.status) {
      // status maps to direction in this model (active = receive, inactive = give).
      if (req.query.status === "inactive") where.direction = "give";
      else if (req.query.status === "settled") where.direction = "receive";
    }

    const search = searchWhere(["name", "phone"], req.query.search);
    if (Object.keys(search).length) where[Op.and] = [search];

    const order = req.query.sort === "receivable_desc"
      ? [["createdAt", "DESC"]]
      : req.query.sort === "name_asc"
        ? [["name", "ASC"]]
        : [["createdAt", "DESC"], ["id", "DESC"]];

    const { rows, count } = await Customer.findAndCountAll({
      where,
      order,
      limit,
      offset,
    });

    const items = [];
    for (const c of rows) {
      items.push(shapeCustomer(c, await customerSummary(c.id, userId)));
    }
    return ok(res, { items, pagination: { page, limit, total: count } });
  } catch (err) {
    console.error("Error listing customers:", err);
    return serverError(res, "Error fetching customers", err);
  }
};

exports.addCustomer = async (req, res) => {
  try {
    const { name, mobile, email, address, notes } = req.body;
    if (!name) return badRequest(res, "Name is required", { name: ["is required"] });

    const customer = await Customer.create({
      userId: userIdOf(req),
      name: String(name).trim(),
      phone: mobile,
      address,
      direction: "receive",
      notes,
    });
    return created(res, shapeCustomer(customer, null), "Customer added successfully");
  } catch (err) {
    console.error("Error adding customer:", err);
    return serverError(res, "Error creating customer", err);
  }
};

exports.getCustomer = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const customer = await Customer.findOne({ where: { id: req.params.id, userId } });
    if (!customer) return notFound(res, "Customer not found");

    const summary = await customerSummary(customer.id, userId);
    const loans = await Loan.findAll({ where: { customerId: customer.id, userId } });
    const transactions = await Transaction.findAll({
      where: { customerId: customer.id, userId },
      order: [["date", "ASC"], ["id", "ASC"]],
    });

    return ok(res, {
      customer: shapeCustomer(customer, summary),
      summary,
      loans: loans.map((l) => ({
        id: l.id,
        title: l.title,
        outstandingPrincipalPaise: Number(l.outstandingPrincipalPaise) || 0,
        pendingInterestPaise: Number(l.pendingInterestPaise) || 0,
        status: l.status,
      })),
      recentTransactions: transactions.slice(-5).reverse().map((t) => ({
        id: t.id,
        type: t.direction === "give" ? "principal_received" : "money_given",
        amountPaise: toPaise(t.amount),
        date: isoDate(t.date),
      })),
    });
  } catch (err) {
    console.error("Error fetching customer:", err);
    return serverError(res, "Error fetching customer", err);
  }
};

// PATCH /api/customers/:customerId
exports.updateCustomer = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const customer = await Customer.findOne({ where: { id: req.params.id, userId } });
    if (!customer) return notFound(res, "Customer not found");

    const { name, mobile, email, address, notes, status } = req.body;
    if (name !== undefined) customer.name = String(name).trim();
    if (mobile !== undefined) customer.phone = mobile;
    if (address !== undefined) customer.address = address;
    if (notes !== undefined) customer.notes = notes;
    if (status !== undefined && ["active", "settled", "inactive"].includes(status)) {
      // direction is the only status-like column here; map settled/inactive to give.
      if (status === "active") customer.direction = "receive";
      else customer.direction = "give";
    }

    await customer.save();
    return ok(res, shapeCustomer(customer, await customerSummary(customer.id, userId)), "Customer updated");
  } catch (err) {
    console.error("Error updating customer:", err);
    return serverError(res, "Error updating customer", err);
  }
};

// GET /api/customers/:customerId/ledger?from=&to=
exports.getCustomerLedger = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const customer = await Customer.findOne({ where: { id: req.params.id, userId } });
    if (!customer) return notFound(res, "Customer not found");

    const where = { customerId: customer.id, userId };
    if (req.query.from || req.query.to) {
      where.date = {};
      if (req.query.from) where.date[Op.gte] = req.query.from;
      if (req.query.to) where.date[Op.lte] = req.query.to;
    }

    const transactions = await Transaction.findAll({
      where,
      order: [["date", "ASC"], ["id", "ASC"]],
    });

    let runningPrincipal = 0;
    const entries = [];
    for (const t of transactions) {
      const amt = toPaise(t.amount);
      const isCredit = t.direction === "give"; // repayment
      if (isCredit) {
        runningPrincipal = Math.max(0, runningPrincipal - amt);
      } else {
        runningPrincipal += amt;
      }
      entries.push({
        transaction: {
          id: t.id,
          type: t.direction === "give" ? "principal_received" : "money_given",
          amountPaise: amt,
          date: isoDate(t.date),
        },
        loanTitle: t.note || "",
        debitPaise: isCredit ? 0 : amt,
        principalCreditPaise: isCredit ? amt : 0,
        interestCreditPaise: 0,
        runningPrincipalBalancePaise: runningPrincipal,
      });
    }

    return ok(res, {
      customerId: customer.id,
      openingBalancePaise: 0,
      closingPrincipalBalancePaise: runningPrincipal,
      entries,
    });
  } catch (err) {
    console.error("Error fetching customer ledger:", err);
    return serverError(res, "Error fetching customer ledger", err);
  }
};

module.exports = exports;
