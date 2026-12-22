const jwt = require("jsonwebtoken");
const User = require("../models/User");

module.exports = async function auth(req, res, next) {
  const deny = () => res.status(401).json({ message: "Please sign in again" });
  const match = /^Bearer (\S+)$/.exec(req.headers.authorization || "");
  if (!match) return deny();
  let session;
  try {
    session = jwt.verify(match[1], process.env.JWT_SECRET, {
      algorithms: ["HS256"], audience: "tracker-web", issuer: "tracker-api"
    });
  } catch { return deny(); }
  if (!/^[a-f0-9]{24}$/.test(session.id) || !Number.isInteger(session.version)) return deny();
  const user = await User.findById(session.id).select("role sessionVersion");
  if (!user || session.version !== (user.sessionVersion ?? 0)) return deny();
  req.user = { id: session.id, role: user.role };
  next();
};
