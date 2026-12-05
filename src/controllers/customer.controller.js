// controllers/customer.controller.js
const { Op } = require("sequelize");
const Customer = require("../models/customer.model");
const Khata = require("../models/khata.model");
const Transaction = require("../models/transaction.model");
const { netBalance, pagination, searchWhere } = require("../utils/khataUtils");

// req.user.id is the authenticated user's UUID (set by auth.middleware).
const userIdOf = (req) => req.user.id;

exports.listCustomers = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { page, limit, offset } = pagination(req.query);
    const where = { userId };
    if (req.query.direction) where.direction = req.query.direction;

    const search = searchWhere(["name", "phone"], req.query.search);
    if (Object.keys(search).length) where[Op.and] = [search];

    const { rows, count } = await Customer.findAndCountAll({
      where,
      order: [["createdAt", "DESC"], ["id", "DESC"]],
      limit,
      offset,
    });

    return res.json({
      customers: rows,
      total: count,
      page,
      limit,
      pages: Math.ceil(count / limit) || 0,
    });
  } catch (err) {
    console.error("Error listing customers:", err);
    return res.status(500).json({ msg: "Error fetching customers" });
  }
};

exports.addCustomer = async (req, res) => {
  try {
    const { name, phone, address, direction, notes } = req.body;
    if (!name) return res.status(400).json({ msg: "Name is required" });

    const dir = direction === "give" ? "give" : "receive";
    const customer = await Customer.create({
      userId: userIdOf(req),
      name: String(name).trim(),
      phone,
      address,
      direction: dir,
      notes,
    });
    return res.status(201).json(customer);
  } catch (err) {
    console.error("Error adding customer:", err);
    return res.status(500).json({ msg: "Error creating customer" });
  }
};

exports.getCustomer = async (req, res) => {
  try {
    const customer = await Customer.findOne({
      where: { id: req.params.id, userId: userIdOf(req) },
    });
    if (!customer) return res.status(404).json({ msg: "Customer not found" });

    const transactions = await Transaction.findAll({
      where: { customerId: customer.id, userId: userIdOf(req) },
      order: [["date", "ASC"], ["id", "ASC"]],
    });

    return res.json({
      customer,
      balance: netBalance(transactions),
      transactionCount: transactions.length,
    });
  } catch (err) {
    console.error("Error fetching customer:", err);
    return res.status(500).json({ msg: "Error fetching customer" });
  }
};

exports.updateCustomer = async (req, res) => {
  try {
    const customer = await Customer.findOne({
      where: { id: req.params.id, userId: userIdOf(req) },
    });
    if (!customer) return res.status(404).json({ msg: "Customer not found" });

    const { name, phone, address, direction, notes } = req.body;
    if (name !== undefined) customer.name = String(name).trim();
    if (phone !== undefined) customer.phone = phone;
    if (address !== undefined) customer.address = address;
    if (notes !== undefined) customer.notes = notes;
    if (direction !== undefined && ["receive", "give"].includes(direction))
      customer.direction = direction;

    await customer.save();
    return res.json(customer);
  } catch (err) {
    console.error("Error updating customer:", err);
    return res.status(500).json({ msg: "Error updating customer" });
  }
};

// Running ledger for one customer: oldest to newest with a running balance.
exports.getCustomerLedger = async (req, res) => {
  try {
    const customer = await Customer.findOne({
      where: { id: req.params.id, userId: userIdOf(req) },
    });
    if (!customer) return res.status(404).json({ msg: "Customer not found" });

    const transactions = await Transaction.findAll({
      where: { customerId: customer.id, userId: userIdOf(req) },
      order: [["date", "ASC"], ["id", "ASC"]],
    });

    let running = 0;
    const entries = transactions.map((t) => {
      const amt = Number(t.amount) || 0;
      const signed = t.direction === "give" ? -amt : amt;
      running += signed;
      return {
        id: t.id,
        date: t.date,
        direction: t.direction,
        amount: amt,
        note: t.note,
        status: t.status,
        dueDate: t.dueDate,
        balance: running,
      };
    });

    return res.json({
      customerId: customer.id,
      name: customer.name,
      direction: customer.direction,
      entries,
      openingBalance: 0,
      closingBalance: running,
    });
  } catch (err) {
    console.error("Error fetching customer ledger:", err);
    return res.status(500).json({ msg: "Error fetching customer ledger" });
  }
};