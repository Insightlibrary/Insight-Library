import jwt from "jsonwebtoken";

export default function auth(req, res, next) {
  const header = req.get("authorization");
  if (!header?.startsWith("Bearer ")) return res.status(401).json({ success: false, message: "Authentication required" });
  const token = header.slice(7).trim();
  if (!token) return res.status(401).json({ success: false, message: "Authentication required" });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    next();
  } catch {
    res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
}
