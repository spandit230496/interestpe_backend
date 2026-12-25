const jwt = require("jsonwebtoken");

// Spec-compliant 401: { success: false, message, error: "TOKEN_EXPIRED" }.
const expired = () => ({
  success: false,
  message: "Your session has expired. Please sign in again.",
  error: "TOKEN_EXPIRED",
});

const authMiddleware = (req, res, next) => {
  let token = req.cookies?.accessToken;

  if (!token && req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) return res.status(401).json(expired());

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json(expired());
  }
};

module.exports = authMiddleware;
