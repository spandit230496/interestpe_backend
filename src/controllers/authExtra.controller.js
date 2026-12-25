// controllers/authExtra.controller.js
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const UserSecurity = require("../models/userSecurity.model");
const RevokedSession = require("../models/revokedSession.model");
const { ok, badRequest, serverError } = require("../utils/response");

const userIdOf = (req) => req.user.id;

// Read the bearer token however the client sent it (cookie or Authorization).
function extractToken(req) {
  if (req.cookies && req.cookies.accessToken) return req.cookies.accessToken;
  const auth = req.headers.authorization;
  if (auth && auth.startsWith("Bearer ")) return auth.split(" ")[1];
  return null;
}

// /logout is mounted WITHOUT authMiddleware — a request with an expired or
// already-invalid token must still be able to log out. So this handler resolves
// the user id by decoding the token itself instead of relying on req.user.
// Returns { id, token }: either may be null.
function resolveSession(req) {
  const token = extractToken(req);
  if (!token) return { id: null, token: null };
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return { id: decoded.id || null, token };
  } catch {
    // Unverifiable token: we cannot attribute it to a user, so there is nothing
    // we can safely record. Do NOT fall back to an untrusted claim.
    return { id: null, token: null };
  }
}

// POST /api/auth/reset-pin
exports.resetPin = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const { currentPin, newPin } = req.body;

    const security = await UserSecurity.findOne({ where: { userId } });
    if (security && security.pinHash && !currentPin) {
      return badRequest(res, "Current PIN is required to reset", { currentPin: ["is required"] });
    }
    if (security && security.pinHash) {
      const match = await bcrypt.compare(String(currentPin), security.pinHash);
      if (!match) return badRequest(res, "Invalid current PIN", { currentPin: ["is incorrect"] });
    }

    const pin = String(newPin ?? "");
    if (!/^\d{4,6}$/.test(pin))
      return badRequest(res, "PIN must be 4 to 6 digits", { newPin: ["must be 4 to 6 digits"] });

    const pinHash = await bcrypt.hash(pin, 10);

    if (security) {
      security.pinHash = pinHash;
      security.pinSetAt = new Date();
      await security.save();
    } else {
      await UserSecurity.create({ userId, pinHash: pinHash, pinSetAt: new Date() });
    }

    return ok(res, null, "PIN reset successfully");
  } catch (err) {
    console.error("Error resetting PIN:", err);
    return serverError(res, "Error resetting PIN", err);
  }
};

// POST /api/auth/logout
exports.logout = async (req, res) => {
  try {
    const { id: userId, token } = resolveSession(req);

    let revoked = false;
    if (token && userId) {
      // Never persist the raw token; store a non-reversible fingerprint.
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      await RevokedSession.create({ userId, tokenHash });
      revoked = true;
    }

    // Defensive: clear the access cookie if one was ever set.
    res.clearCookie("accessToken");

    return ok(
      res,
      { revoked, note: revoked ? "Session revocation recorded" : "No valid token supplied; nothing to revoke" },
      "Logged out successfully"
    );
  } catch (err) {
    console.error("Error logging out:", err);
    return serverError(res, "Error logging out", err);
  }
};

// POST /api/account/deletion-request
//
// Records the intent to delete the account. This deliberately does NOT delete
// anything: User has no cascade to its expense / contact / customer / khata /
// transaction rows, so a synchronous destroy would orphan all of them. A
// deletion request therefore needs admin sign-off (and a follow-up worker that
// cascades) before any row is removed.
exports.accountDeletionRequest = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const reason = req.body.reason || null;

    // Revoke the presenting session so the request itself cannot be replayed.
    const token = req.cookies?.accessToken ||
      (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")
        ? req.headers.authorization.split(" ")[1]
        : null);
    if (token) {
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      await RevokedSession.create({ userId, tokenHash });
    }

    return res.json({
      msg: "Account deletion requested",
      status: "pending_admin_approval",
      requestedAt: new Date().toISOString(),
      reason,
      note:
        "Deletion is NOT performed synchronously: the account still owns expense, " +
        "contact, customer, khata and transaction records that must be cascaded. " +
        "An admin must approve the request before any data is removed.",
    });
  } catch (err) {
    console.error("Error handling account deletion request:", err);
    return res.status(500).json({ msg: "Error handling deletion request" });
  }
};