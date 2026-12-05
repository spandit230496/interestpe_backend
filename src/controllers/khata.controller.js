// controllers/khata.controller.js
const { Op, fn, col } = require("sequelize");
const Khata = require("../models/khata.model");
const Customer = require("../models/customer.model");
const Transaction = require("../models/transaction.model");
const { netBalance, pagination } = require("../utils/khataUtils");

const userIdOf = (req) => req.user.id;

exports.listKhatas = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { page, limit, offset } = pagination(req.query);
    const where = { userId };
    if (req.query.direction) where.direction = req.query.direction;

    const { rows, count } = await Khata.findAndCountAll({
      where,
      order: [["createdAt", "DESC"], ["id", "DESC"]],
      limit,
      offset,
    });

    // Attach the standing balance per khata in one grouped query (avoids N+1).
    const balances = await Transaction.findAll({
      where: { userId, khataId: { [Op.ne]: null } },
      attributes: [
        "khataId",
        [fn("SUM", col("amount")), "sum"],
      ],
      group: ["khataId"],
      raw: true,
    });
    const balByKhata = Object.fromEntries(
      balances.map((b) => [b.khataId, Number(b.sum) || 0])
    );

    const items = rows.map((k) => ({
      ...k.toJSON(),
      balance:
        k.direction === "give" ? -balByKhata[k.id] : balByKhata[k.id] || 0,
    }));

    return res.json({ khatas: items, total: count, page, limit });
  } catch (err) {
    console.error("Error listing khatas:", err);
    return res.status(500).json({ msg: "Error fetching khatas" });
  }
};

exports.createKhata = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { customerId, name, direction, notes } = req.body;
    if (!customerId && !name)
      return res.status(400).json({ msg: "customerId or name is required" });

    let dir = direction === "give" ? "give" : "receive";
    let resolvedName = name;

    if (customerId) {
      const customer = await Customer.findOne({ where: { id: customerId, userId } });
      if (!customer) return res.status(404).json({ msg: "Customer not found" });
      if (!name) resolvedName = customer.name;
      if (!direction) dir = customer.direction;
    }

    const khata = await Khata.create({
      userId,
      customerId: customerId || null,
      name: resolvedName,
      direction: dir,
      notes,
    });
    return res.status(201).json(khata);
  } catch (err) {
    console.error("Error creating khata:", err);
    return res.status(500).json({ msg: "Error creating khata" });
  }
};

exports.getKhata = async (req, res) => {
  try {
    const khata = await Khata.findOne({
      where: { id: req.params.id, userId: userIdOf(req) },
    });
    if (!khata) return res.status(404).json({ msg: "Khata not found" });

    const transactions = await Transaction.findAll({
      where: { khataId: khata.id, userId: userIdOf(req) },
      order: [["date", "ASC"], ["id", "ASC"]],
    });

    return res.json({
      khata,
      balance: netBalance(transactions),
      transactions,
      transactionCount: transactions.length,
    });
  } catch (err) {
    console.error("Error fetching khata:", err);
    return res.status(500).json({ msg: "Error fetching khata" });
  }
};