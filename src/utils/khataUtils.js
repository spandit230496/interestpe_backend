// utils/khataUtils.js
// Shared aggregation helpers for the khata domain.
//
// Balance semantics (the single definition every endpoint reuses):
//   - direction "receive" = money owed TO the user   (receivable)
//   - direction "give"    = money owed BY the user   (payable)
//   - net balance = sum(receive) - sum(give) over ALL transactions,
//     pending or settled. This is the standing khata balance.
//   - dues use only `status = "pending"` (a settled entry is no longer a due).

const { Op } = require("sequelize");

// Running/standing balance over a set of transactions. Positive = receivable.
function netBalance(transactions) {
  return transactions.reduce((acc, t) => {
    const amt = Number(t.amount) || 0;
    return t.direction === "give" ? acc - amt : acc + amt;
  }, 0);
}

// Totals split by direction, optionally restricted to a status.
function totalsByDirection(transactions, status) {
  let receive = 0;
  let give = 0;
  for (const t of transactions) {
    if (status && t.status !== status) continue;
    const amt = Number(t.amount) || 0;
    if (t.direction === "give") give += amt;
    else receive += amt;
  }
  return { receive, give, net: receive - give };
}

// Parse page/limit from a query string with sane bounds.
function pagination(query, defaultLimit = 20, maxLimit = 100) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

// Build a Sequelize where clause from the khata search params used by the
// list endpoints: direction, status, customerId, khataId, from/to (dates).
function txFilter(params) {
  const where = {};
  if (params.direction) where.direction = params.direction;
  if (params.status) where.status = params.status;
  if (params.customerId) where.customerId = params.customerId;
  if (params.khataId) where.khataId = params.khataId;
  if (params.from || params.to) {
    where.date = {};
    if (params.from) where.date[Op.gte] = params.from;
    if (params.to) where.date[Op.lte] = params.to;
  }
  return where;
}

// Case-insensitive substring match across several string columns.
function searchWhere(columns, term) {
  if (!term) return {};
  const patterns = columns.map((c) => ({
    [c]: { [Op.iLike]: `%${term}%` },
  }));
  return { [Op.or]: patterns };
}

module.exports = {
  netBalance,
  totalsByDirection,
  pagination,
  txFilter,
  searchWhere,
};