// controllers/sync.controller.js
const SyncChange = require("../models/syncChange.model");
const Customer = require("../models/customer.model");
const Transaction = require("../models/transaction.model");
const { Op } = require("sequelize");

const userIdOf = (req) => req.user.id;

// Apply one uploaded change to the database. Supports customer and transaction
// creates/updates. Returns the stored record id.
async function applyChange(userId, change) {
  const { entityType, entityId, operation, payload } = change;
  const data = payload || {};
  let id = entityId;

  if (entityType === "customer") {
    let customer = null;
    if (id) customer = await Customer.findOne({ where: { id, userId } });

    if (operation === "create") {
      if (!data.name) throw new Error("customer payload requires name");
      customer = await Customer.create({
        userId,
        name: data.name,
        phone: data.phone,
        address: data.address,
        direction: data.direction === "give" ? "give" : "receive",
        notes: data.notes,
      });
      id = customer.id;
    } else if (operation === "update") {
      if (!customer) throw new Error("customer not found for update");
      for (const k of ["name", "phone", "address", "notes"]) {
        if (data[k] !== undefined) customer[k] = data[k];
      }
      if (data.direction && ["receive", "give"].includes(data.direction))
        customer.direction = data.direction;
      await customer.save();
    } else if (operation === "delete") {
      if (!customer) throw new Error("customer not found for delete");
      await customer.destroy();
      return null;
    }
    return id;
  }

  if (entityType === "transaction") {
    let tx = null;
    if (id) tx = await Transaction.findOne({ where: { id, userId } });

    if (operation === "create") {
      const amount = Number(data.amount);
      if (!Number.isFinite(amount)) throw new Error("transaction payload requires amount");
      tx = await Transaction.create({
        userId,
        khataId: data.khataId || null,
        customerId: data.customerId || null,
        direction: data.direction === "give" ? "give" : "receive",
        amount,
        note: data.note,
        date: data.date || new Date().toISOString().slice(0, 10),
        dueDate: data.dueDate || null,
        status: data.status === "settled" ? "settled" : "pending",
      });
      id = tx.id;
    } else if (operation === "update") {
      if (!tx) throw new Error("transaction not found for update");
      if (data.amount !== undefined) tx.amount = Number(data.amount);
      if (data.note !== undefined) tx.note = data.note;
      if (data.date !== undefined) tx.date = data.date;
      if (data.dueDate !== undefined) tx.dueDate = data.dueDate;
      if (data.status !== undefined && ["pending", "settled"].includes(data.status))
        tx.status = data.status;
      if (data.direction !== undefined && ["receive", "give"].includes(data.direction))
        tx.direction = data.direction;
      await tx.save();
    } else if (operation === "delete") {
      if (!tx) throw new Error("transaction not found for delete");
      await tx.destroy();
      return null;
    }
    return id;
  }

  throw new Error(`Unsupported entity type: ${entityType}`);
}

// POST /api/sync — upload local changes.
exports.uploadChanges = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const changes = Array.isArray(req.body.changes) ? req.body.changes : [req.body];
    if (!changes.length) return res.status(400).json({ msg: "No changes provided" });

    const applied = [];
    const failed = [];

    for (const change of changes) {
      const row = await SyncChange.create({
        userId,
        direction: "inbound",
        entityType: change.entityType,
        entityId: change.entityId,
        operation: change.operation,
        payload: change.payload || {},
        sent: true,
      });

      try {
        const id = await applyChange(userId, change);
        row.entityId = id || change.entityId;
        await row.save();
        applied.push({ changeId: row.id, entityId: id });
      } catch (e) {
        failed.push({ changeId: row.id, error: e.message });
      }
    }

    return res.json({ applied: applied.length, failed: failed.length, results: applied, errors: failed });
  } catch (err) {
    console.error("Error uploading sync changes:", err);
    return res.status(500).json({ msg: "Error uploading changes" });
  }
};

// GET /api/sync/changes — download server changes for this user.
exports.getServerChanges = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const since = req.query.since ? new Date(req.query.since) : null;

    const where = { userId, direction: "outbound", sent: false };
    if (since && !isNaN(since)) where.createdAt = { [Op.gte]: since };

    const changes = await SyncChange.findAll({
      where,
      order: [["createdAt", "ASC"]],
      limit: 500,
    });

    return res.json({ changes, count: changes.length, lastSyncAt: since ? since.toISOString() : null });
  } catch (err) {
    console.error("Error fetching sync changes:", err);
    return res.status(500).json({ msg: "Error fetching changes" });
  }
};