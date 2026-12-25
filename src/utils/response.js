// utils/response.js
// Spec-compliant response helpers.
//
// The spec's standard envelope is:
//   success: { success: true, message?, data }
//   error:   { success: false, message, error? }   (or validation errors)
//
// Every adapter in this project uses these so the Flutter client (which parses
// `data` from the envelope) receives the documented contract.

function ok(res, data, message, status = 200) {
  const body = { success: true };
  if (message !== undefined) body.message = message;
  body.data = data === undefined ? null : data;
  return res.status(status).json(body);
}

function created(res, data, message) {
  return ok(res, data, message, 201);
}

// Standard 401 (spec: TOKEN_EXPIRED).
function unauthorized(res, message = "Your session has expired. Please sign in again.") {
  return res.status(401).json({
    success: false,
    message,
    error: "TOKEN_EXPIRED",
  });
}

// Standard 403 (spec: FORBIDDEN).
function forbidden(res, message = "You do not have permission to perform this action.") {
  return res.status(403).json({
    success: false,
    message,
    error: "FORBIDDEN",
  });
}

// Standard 400 / 422 validation error (spec: errors fieldName: [detail]).
function badRequest(res, message = "Validation failed", errors) {
  const body = { success: false, message };
  if (errors) body.errors = errors;
  return res.status(400).json(body);
}

function notFound(res, message = "Not found") {
  return res.status(404).json({ success: false, message });
}

function serverError(res, message = "Internal server error", err) {
  console.error("API error:", err || message);
  return res.status(500).json({ success: false, message });
}

// Convert a rupee float amount to integer paise (round to nearest).
function toPaise(amount) {
  return Math.round(Number(amount || 0) * 100);
}

// Convert integer paise back to a rupee float.
function fromPaise(paise) {
  return Number(paise || 0) / 100;
}

module.exports = {
  ok,
  created,
  unauthorized,
  forbidden,
  badRequest,
  notFound,
  serverError,
  toPaise,
  fromPaise,
};
