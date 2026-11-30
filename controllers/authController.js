import { registerUser, loginUser, getCurrentUser, requestPasswordReset, resetPassword } from "../services/authService.js";

export async function register(req, res) { const user = await registerUser(req.body); res.status(201).json({ success: true, message: "User registered", user }); }
export async function login(req, res) { const result = await loginUser(req.body); res.json({ success: true, message: "Login successful", ...result }); }
export async function me(req, res) { res.json({ success: true, ...(await getCurrentUser(req.user.id)) }); }
export async function forgotPassword(req, res) { res.json({ success: true, message: await requestPasswordReset(req.body.email) }); }
export async function changePassword(req, res) { res.json({ success: true, ...(await resetPassword(req.body)) }); }
