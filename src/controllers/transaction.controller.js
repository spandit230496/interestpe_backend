// controllers/transaction.controller.js
const { Op } = require("sequelize");
const Transaction = require("../models/transaction.model");
const Khata = require("../models/khata.model");
const { pagination, txFilter, searchWhere } = require("../utils/khataUtils");

const userIdOf = (req) => req.user.id;

exports.listTransactions = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { page, limit, offset } = pagination(req.query, 50);

    const where = { userId };
    Object.assign(where, txFilter(req.query));

    const search = searchWhere(["note"], req.query.search);
    if (Object.keys(search).length)
      where[Op.and] = [where[Op.and], search].filter(Boolean);

    const { rows, count } = await Transaction.findAndCountAll({
      where,
      order: [["date", "DESC"], ["createdAt", "DESC"], ["id", "DESC"]],
      limit,
      offset,
    });

    return res.json({
      transactions: rows,
      total: count,
      page,
      limit,
      pages: Math.ceil(count / limit) || 0,
    });
  } catch (err) {
    console.error("Error listing transactions:", err);
    return res.status(500).json({ msg: "Error fetching transactions" });
  }
};

exports.recentTransactions = async (req, res) => {
  try {
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const rows = await Transaction.findAll({
      where: { userId: userIdOf(req) },
      order: [["date", "DESC"], ["createdAt", "DESC"], ["id", "DESC"]],
      limit,
    });
    return res.json({ transactions: rows, limit });
  } catch (err) {
    console.error("Error fetching recent transactions:", err);
    return res.status(500).json({ msg: "Error fetching recent transactions" });
  }
};

exports.getTransaction = async (req, res) => {
  try {
    const tx = await Transaction.findOne({
      where: { id: req.params.id, userId: userIdOf(req) },
    });
    if (!tx) return res.status(404).json({ msg: "Transaction not found" });
    return res.json(tx);
  } catch (err) {
    console.error("Error fetching transaction:", err);
    return res.status(500).json({ msg: "Error fetching transaction" });
  }
};

exports.updateTransaction = async (req, res) => {
  try {
    const tx = await Transaction.findOne({
      where: { id: req.params.id, userId: userIdOf(req) },
    });
    if (!tx) return res.status(404).json({ msg: "Transaction not found" });

    const { amount, note, date, dueDate, status, direction, khataId, customerId } =
      req.body;
    if (amount !== undefined) {
      const amt = Number(amount);
      if (!Number.isFinite(amt) || amt < 0)
        return res.status(400).json({ msg: "Amount must be a non-negative number" });
      tx.amount = amt;
    }
    if (note !== undefined) tx.note = note;
    if (date !== undefined) tx.date = date;
    if (dueDate !== undefined) tx.dueDate = dueDate;
    if (status !== undefined && ["pending", "settled"].includes(status))
      tx.status = status;
    if (direction !== undefined && ["receive", "give"].includes(direction))
      tx.direction = direction;
    if (customerId !== undefined) tx.customerId = customerId;
    if (khataId !== undefined) {
      const khata = await Khata.findOne({
        where: { id: khataId, userId: userIdOf(req) },
      });
      if (!khata) return res.status(404).json({ msg: "Khata not found" });
      tx.khataId = khataId;
    }

    await tx.save();
    return res.json(tx);
  } catch (err) {
    console.error("Error updating transaction:", err);
    return res.status(500).json({ msg: "Error updating transaction" });
  }
};

exports.deleteTransaction = async (req, res) => {
  try {
    const tx = await Transaction.findOne({
      where: { id: req.params.id, userId: userIdOf(req) },
    });
    if (!tx) return res.status(404).json({ msg: "Transaction not found" });
    await tx.destroy();
    return res.json({ msg: "Transaction deleted" });
  } catch (err) {
    console.error("Error deleting transaction:", err);
    return res.status(500).json({ msg: "Error deleting transaction" });
  }
};