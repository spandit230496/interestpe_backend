// controllers/settings.controller.js
// Spec-compliant Settings, Notifications, Profile and Backup endpoints (Module H).
//
//   GET   /api/settings                     (partial or full AppSettings JSON)
//   PATCH /api/settings                     (partial or full AppSettings JSON)
//   GET   /api/notifications?page=&limit=&unreadOnly=
//   PATCH /api/notifications/:id/read
//   PATCH /api/notifications/read-all
//   GET   /api/backup/export
//
// Money INTEGER PAISE; timestamps ISO-8601 UTC.
const { Op } = require("sequelize");
const AppSettings = require("../models/appSettings.model");
const Notification = require("../models/notification.model");
const User = require("../models/user.model");
const Loan = require("../models/loan.model");
const Customer = require("../models/customer.model");
const Transaction = require("../models/transaction.model");
const InterestRecord = require("../models/interestRecord.model");
const { pagination } = require("../utils/khataUtils");
const { ok, serverError, badRequest, notFound } = require("../utils/response");

const userIdOf = (req) => req.user.id;

// ---- settings -----------------------------------------------------------

function defaultSettings(userId) {
  return {
    userId,
    notifyPaymentReceived: true,
    notifyUpcomingDue: true,
    notifyNewLoan: true,
    notifyInterestUpdate: true,
    notifyPaymentReminder: true,
    defaultPaymentMethod: "cash",
    businessName: null,
    currencyCode: "INR",
    reminderLeadDays: 3,
  };
}

function shapeSettings(s) {
  return {
    notifyPaymentReceived: !!s.notifyPaymentReceived,
    notifyUpcomingDue: !!s.notifyUpcomingDue,
    notifyNewLoan: !!s.notifyNewLoan,
    notifyInterestUpdate: !!s.notifyInterestUpdate,
    notifyPaymentReminder: !!s.notifyPaymentReminder,
    defaultPaymentMethod: s.defaultPaymentMethod,
    businessName: s.businessName || null,
    currencyCode: s.currencyCode,
    reminderLeadDays: s.reminderLeadDays,
  };
}

exports.getSettings = async (req, res) => {
  try {
    const userId = userIdOf(req);
    let settings = await AppSettings.findOne({ where: { userId } });
    if (!settings) {
      settings = await AppSettings.create(defaultSettings(userId));
    }
    return ok(res, shapeSettings(settings));
  } catch (err) {
    return serverError(res, "Error fetching settings", err);
  }
};

exports.updateSettings = async (req, res) => {
  try {
    const userId = userIdOf(req);
    let settings = await AppSettings.findOne({ where: { userId } });
    if (!settings) settings = await AppSettings.create(defaultSettings(userId));

    const booleanFields = [
      "notifyPaymentReceived",
      "notifyUpcomingDue",
      "notifyNewLoan",
      "notifyInterestUpdate",
      "notifyPaymentReminder",
    ];
    const updatable = [
      ...booleanFields,
      "defaultPaymentMethod",
      "businessName",
      "currencyCode",
      "reminderLeadDays",
    ];
    for (const field of updatable) {
      if (req.body[field] !== undefined) settings[field] = req.body[field];
    }
    await settings.save();
    return ok(res, shapeSettings(settings));
  } catch (err) {
    return serverError(res, "Error updating settings", err);
  }
};

// ---- notifications --------------------------------------------------------

exports.listNotifications = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { page, limit, offset } = pagination(req.query);
    const where = { userId };
    if (req.query.unreadOnly === "true" || req.query.unreadOnly === true) {
      where.isRead = false;
    }

    const { rows, count } = await Notification.findAndCountAll({
      where,
      order: [["createdAt", "DESC"], ["id", "DESC"]],
      limit,
      offset,
    });

    return ok(res, {
      items: rows.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        body: n.body,
        customerId: n.customerId,
        loanId: n.loanId,
        amountPaise: Number(n.amountPaise) || 0,
        isRead: !!n.isRead,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt ? n.createdAt.toISOString() : null,
      })),
      pagination: { page, limit, total: count },
    });
  } catch (err) {
    return serverError(res, "Error fetching notifications", err);
  }
};

exports.markNotificationRead = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const n = await Notification.findOne({ where: { id: req.params.id, userId } });
    if (!n) return notFound(res, "Notification not found");
    n.isRead = true;
    n.readAt = new Date();
    await n.save();
    return ok(res, { id: n.id, isRead: true });
  } catch (err) {
    return serverError(res, "Error marking notification read", err);
  }
};

exports.markAllNotificationsRead = async (req, res) => {
  try {
    const userId = userIdOf(req);
    await Notification.update(
      { isRead: true, readAt: new Date() },
      { where: { userId, isRead: false } }
    );
    return ok(res, { updated: true });
  } catch (err) {
    return serverError(res, "Error marking all notifications read", err);
  }
};

// ---- backup / sync ---------------------------------------------------------

exports.exportBackup = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const [user, loans, customers, transactions, interestRecords] = await Promise.all([
      User.findOne({ where: { userId }, attributes: { exclude: ["password"] } }),
      Loan.findAll({ where: { userId } }),
      Customer.findAll({ where: { userId } }),
      Transaction.findAll({ where: { userId } }),
      InterestRecord.findAll({ where: { userId } }),
    ]);

    const iso = (d) => (d ? new Date(d).toISOString() : null);

    return ok(res, {
      exportedAt: new Date().toISOString(),
      appVersion: "1.0.0",
      user: user
        ? {
            id: user.userId,
            fullName: user.fullName,
            phoneNumber: user.phoneNumber,
            username: user.username,
            emailId: user.emailId,
          }
        : null,
      customers: customers.map((c) => ({
        id: c.id,
        name: c.name,
        mobile: c.phone,
        address: c.address,
        notes: c.notes,
        direction: c.direction,
        createdAt: iso(c.createdAt),
        updatedAt: iso(c.updatedAt),
      })),
      loans: loans.map((l) => ({
        id: l.id,
        customerId: l.customerId,
        title: l.title,
        originalPrincipalPaise: Number(l.originalPrincipalPaise) || 0,
        totalGivenPaise: Number(l.totalGivenPaise) || 0,
        outstandingPrincipalPaise: Number(l.outstandingPrincipalPaise) || 0,
        principalPaidPaise: Number(l.principalPaidPaise) || 0,
        interestRate: Number(l.interestRate) || 0,
        interestFrequency: l.interestFrequency,
        startDate: l.startDate ? String(l.startDate).slice(0, 10) : null,
        dueDate: l.dueDate ? String(l.dueDate).slice(0, 10) : null,
        crystallizedInterestPaise: Number(l.crystallizedInterestPaise) || 0,
        interestPaidPaise: Number(l.interestPaidPaise) || 0,
        pendingInterestPaise: Number(l.pendingInterestPaise) || 0,
        status: l.status,
        createdAt: iso(l.createdAt),
        updatedAt: iso(l.updatedAt),
      })),
      transactions: transactions.map((t) => ({
        id: t.id,
        loanId: t.khataId,
        customerId: t.customerId,
        direction: t.direction,
        amountPaise: Math.round(Number(t.amount || 0) * 100),
        date: t.date ? String(t.date).slice(0, 10) : null,
        status: t.status,
        createdAt: iso(t.createdAt),
      })),
      interestRecords: interestRecords.map((r) => ({
        id: r.id,
        loanId: r.loanId,
        customerId: r.customerId,
        principalPaise: Number(r.principalPaise) || 0,
        interestRate: Number(r.interestRate) || 0,
        frequency: r.frequency,
        periodStart: r.periodStart ? String(r.periodStart).slice(0, 10) : null,
        periodEnd: r.periodEnd ? String(r.periodEnd).slice(0, 10) : null,
        timeFactor: Number(r.timeFactor) || 0,
        interestAmountPaise: Number(r.interestAmountPaise) || 0,
        reason: r.reason,
        calculatedAt: iso(r.calculatedAt),
      })),
    });
  } catch (err) {
    return serverError(res, "Error exporting backup", err);
  }
};

// ---- profile (/me) ---------------------------------------------------------

// GET /api/profile/me — spec Profile object wrapped in {success, data}.
exports.getMe = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const user = await User.findOne({
      where: { userId },
      attributes: { exclude: ["password"] },
    });
    if (!user) return notFound(res, "User not found");
    return ok(res, {
      userId: user.userId,
      fullName: user.fullName,
      dateOfBirth: user.dateOfBirth ? String(user.dateOfBirth).slice(0, 10) : null,
      gender: user.gender,
      phoneNumber: user.phoneNumber,
      username: user.username,
      emailId: user.emailId,
      isVerified: !!user.isVerified,
    });
  } catch (err) {
    return serverError(res, "Error fetching profile", err);
  }
};

// PATCH /api/profile/me
exports.updateMe = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const user = await User.findOne({ where: { userId } });
    if (!user) return notFound(res, "User not found");

    // Accept both the spec's field names ({name, mobile, businessName, email})
    // and the model's canonical names.
    const updatable = ["fullName", "dateOfBirth", "gender", "emailId", "username"];
    const aliases = { name: "fullName", mobile: "phoneNumber", email: "emailId" };
    const apply = (field, value) => {
      if (value !== undefined) user[field] = value;
    };
    for (const field of updatable) {
      if (req.body[field] !== undefined) apply(field, req.body[field]);
    }
    for (const [alias, field] of Object.entries(aliases)) {
      if (req.body[alias] !== undefined && updatable.includes(field)) apply(field, req.body[alias]);
      else if (req.body[alias] !== undefined) apply(field, req.body[alias]);
    }
    await user.save();

    return ok(
      res,
      {
        userId: user.userId,
        fullName: user.fullName,
        dateOfBirth: user.dateOfBirth ? String(user.dateOfBirth).slice(0, 10) : null,
        gender: user.gender,
        phoneNumber: user.phoneNumber,
        username: user.username,
        emailId: user.emailId,
        isVerified: !!user.isVerified,
      },
      "Profile updated"
    );
  } catch (err) {
    return serverError(res, "Error updating profile", err);
  }
};

module.exports = exports;
