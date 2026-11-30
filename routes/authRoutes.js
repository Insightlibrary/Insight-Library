import { Router } from "express";
import auth from "../middleware/auth.js";
import { authLimiter } from "../middleware/rateLimits.js";
import { register, login, me, forgotPassword, changePassword } from "../controllers/authController.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();
router.post("/register", authLimiter, asyncHandler(register));
router.post("/login", authLimiter, asyncHandler(login));
router.get("/me", auth, asyncHandler(me));
router.post("/forgot-password", authLimiter, asyncHandler(forgotPassword));
router.post("/reset-password", authLimiter, asyncHandler(changePassword));
export default router;
