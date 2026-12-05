// controllers/profile.controller.js
const User = require("../models/user.model");
const UserSecurity = require("../models/userSecurity.model");

const userIdOf = (req) => req.user.id;

// Shape a User row for the API. password is NEVER returned — the existing
// credential flow owns it — and PIN material lives in UserSecurity, not here.
function safeProfile(user, hasPin) {
  const { password, ...rest } = user.dataValues;
  return { ...rest, hasPin: !!hasPin };
}

exports.getProfile = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const user = await User.findOne({
      where: { userId },
      attributes: { exclude: ["password"] },
    });
    if (!user) return res.status(404).json({ msg: "User not found" });

    const security = await UserSecurity.findOne({ where: { userId } });
    return res.json(safeProfile(user, security && security.pinHash));
  } catch (err) {
    console.error("Error fetching profile:", err);
    return res.status(500).json({ msg: "Error fetching profile" });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const userId = userIdOf(req);
    const user = await User.findOne({ where: { userId } });
    if (!user) return res.status(404).json({ msg: "User not found" });

    // Whitelisted fields only. password and phoneNumber are never updated here:
    // password has its own credential flow, and phoneNumber is the auth identity.
    const updatable = ["fullName", "dateOfBirth", "gender", "emailId", "username"];
    for (const field of updatable) {
      if (req.body[field] !== undefined) user[field] = req.body[field];
    }

    await user.save();
    const security = await UserSecurity.findOne({ where: { userId } });

    return res.json(safeProfile(user, security && security.pinHash));
  } catch (err) {
    console.error("Error updating profile:", err);
    return res.status(500).json({ msg: "Error updating profile" });
  }
};