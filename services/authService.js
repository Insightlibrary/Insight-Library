import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import PasswordReset from "../models/PasswordReset.js";
import sendGmail from "../config/gmail.js";

const safeUser = (user) => ({ id: user._id, name: user.name, email: user.email, role: user.role === "admin" ? "admin" : "user" });

export async function registerUser({ name, email, password, age }) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!String(name || "").trim() || !normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || typeof password !== "string" || password.length < 8 || password.length > 128) {
    const error = new Error("Provide a valid name, email and password (8–128 characters)"); error.statusCode = 400; throw error;
  }
  if (await User.exists({ email: normalizedEmail })) { const error = new Error("An account with this email already exists"); error.statusCode = 409; throw error; }
  const user = await User.create({ name: String(name).trim(), email: normalizedEmail, password: await bcrypt.hash(password, 12), ...(Number.isInteger(Number(age)) && Number(age) > 0 ? { age: Number(age) } : {}) });
  return safeUser(user);
}

export async function loginUser({ email, password }) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!normalizedEmail || typeof password !== "string") { const error = new Error("Email and password are required"); error.statusCode = 400; throw error; }
  const user = await User.findOne({ email: normalizedEmail });
  if (!user || !(await bcrypt.compare(password, user.password))) { const error = new Error("Invalid email or password"); error.statusCode = 401; throw error; }
  const token = jwt.sign({ id: user._id.toString(), role: user.role === "admin" ? "admin" : "user" }, process.env.JWT_SECRET, { algorithm: "HS256", expiresIn: process.env.JWT_EXPIRES_IN || "1d", issuer: "insight-library-api", audience: "insight-library-frontend" });
  return { token, user: safeUser(user) };
}

export async function getCurrentUser(userId) {
  const user = await User.findById(userId).select("name email role");
  if (!user) { const error = new Error("User not found"); error.statusCode = 404; throw error; }
  return safeUser(user);
}

export async function requestPasswordReset(email) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!normalizedEmail) { const error = new Error("Email is required"); error.statusCode = 400; throw error; }
  const generic = "If an account exists with that email, a reset link has been sent.";
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) return generic;
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  await PasswordReset.deleteMany({ userId: user._id });
  await PasswordReset.create({ userId: user._id, token: tokenHash, expiresAt: new Date(Date.now() + 15 * 60 * 1000) });
  const frontend = process.env.FRONTEND_URL || "https://insight-library.pages.dev";
  const resetLink = `${frontend.replace(/\/$/, "")}/reset-password.html?token=${encodeURIComponent(rawToken)}`;
  const safeName = String(user.name || "there").replace(/[&<>"']/g, "");
  try {
    await sendGmail({ to: user.email, subject: "Reset your Insight-Library password", html: `<h2>Password Reset</h2><p>Hello ${safeName},</p><p>Use this link within 15 minutes. It can only be used once:</p><p><a href="${resetLink}">Reset password</a></p><p>If you did not request this, ignore this email.</p>` });
  } catch (error) {
    console.error("Password reset email failed:", {
      status: error.response?.status || error.statusCode || error.status || null,
      code: error.code || null,
      googleError: error.response?.data?.error || error.errors?.[0]?.reason || null,
    });
    await PasswordReset.deleteMany({ userId: user._id });
    throw error;
  }
  return generic;
}

export async function resetPassword({ token, newPassword }) {
  if (typeof token !== "string" || !token || typeof newPassword !== "string" || newPassword.length < 8 || newPassword.length > 128) { const error = new Error("A valid reset token and password (8–128 characters) are required"); error.statusCode = 400; throw error; }
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  // Atomically consume the one-time token so simultaneous requests cannot reuse it.
  const reset = await PasswordReset.findOneAndDelete({ token: tokenHash, expiresAt: { $gt: new Date() } });
  if (!reset) { const error = new Error("This reset link is invalid, expired, or has already been used. Request a new one."); error.statusCode = 400; throw error; }
  const user = await User.findById(reset.userId);
  if (!user) { const error = new Error("This reset link is invalid, expired, or has already been used. Request a new one."); error.statusCode = 400; throw error; }
  user.password = await bcrypt.hash(newPassword, 12);
  await user.save();
  await PasswordReset.deleteMany({ userId: user._id });
  return { message: "Password reset successfully. You can now sign in with your new password." };
}
