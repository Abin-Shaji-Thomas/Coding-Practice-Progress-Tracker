// All current write endpoints accept flat objects of strings.
const attempts = new Map();
module.exports = function guard(req, res, next) {
  res.set("Cache-Control", "no-store");
  res.set("X-Content-Type-Options", "nosniff");
  if (["POST", "PUT", "PATCH"].includes(req.method)) {
    const data = req.body;
    if (!data || typeof data !== "object" || Array.isArray(data))
      return res.status(400).json({ message: "Expected a JSON object" });
    for (const [field, value] of Object.entries(data)) {
      if (typeof value !== "string" || value.length > 2048)
        return res.status(400).json({ message: "Invalid form data" });
      if (/password/i.test(field)) {
        if (Buffer.byteLength(value) > 72)
          return res.status(400).json({ message: "Password exceeds 72 UTF-8 bytes" });
      } else {
        data[field] = value.trim();
      }
    }
    if (data.email) data.email = data.email.toLowerCase();
    if (data.name?.length > 100 || data.email?.length > 254)
      return res.status(400).json({ message: "Account details too long" });
    if (/^\/auth\//i.test(req.path)) {
      const now = Date.now();
      for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
      const key = req.ip;
      const entry = attempts.get(key) || { count: 0, until: now + 60000 };
      if (++entry.count > 30 || (!attempts.has(key) && attempts.size >= 10000))
        return res.status(429).json({ message: "Try again in a minute" });
      attempts.set(key, entry);
    }
  }
  next();
};
