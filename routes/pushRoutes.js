import { Router } from "express";
import { getVapidPublicKey, savePushSubscription, removePushSubscription } from "../services/webPushService.js";

const router = Router();

// The public key is safe to expose; the private key must remain on the API server.
router.get("/public-key", (req, res) => {
  const publicKey = getVapidPublicKey();
  if (!publicKey) return res.status(503).json({ message: "Browser notifications are not configured yet." });
  res.set("Cache-Control", "public, max-age=3600").json({ publicKey });
});

// Visitors subscribe only after explicitly granting browser notification permission.
router.post("/subscribe", async (req, res, next) => {
  try {
    await savePushSubscription(req.body?.subscription, req.get("user-agent"));
    res.status(201).json({ success: true, message: "Notification subscription saved." });
  } catch (error) {
    if (error.statusCode === 400) return res.status(400).json({ success: false, message: error.message });
    next(error); // Let the central error handler report unexpected database/server failures.
  }
});

router.post("/unsubscribe", async (req, res) => {
  try {
    if (!req.body?.endpoint) return res.status(400).json({ message: "A subscription endpoint is required." });
    await removePushSubscription(req.body.endpoint);
    res.json({ success: true });
  } catch { res.status(400).json({ success: false, message: "Invalid subscription endpoint." }); }
});

export default router;
