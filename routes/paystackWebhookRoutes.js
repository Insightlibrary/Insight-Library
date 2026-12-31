import express from "express";
import Purchase from "../models/Purchase.js";
import User from "../models/User.js";

import {
  verifyPaystackWebhookSignature
} from "../services/paystackWebhookSignature.js";

import {
  processPaystackChargeSuccess
} from "../services/paystackWebhookProcessor.js";

export function createPaystackWebhookRouter({
  PurchaseModel = Purchase,
  UserModel = User,
  verifySignature = verifyPaystackWebhookSignature,
  processEvent = processPaystackChargeSuccess,
  getSignatureConfig = () => ({
    webhookSecrets: [
      process.env.PAYSTACK_WEBHOOK_SECRET,
      ...(process.env.PAYSTACK_WEBHOOK_SECRETS || "").split(",")
    ]
      .map(secret => secret?.trim())
      .filter(Boolean),
    legacySecret: process.env.PAYSTACK_SECRET_KEY
  })
} = {}) {
  const router = express.Router();

  router.post("/", async (req, res) => {
    const rawBody = req.body;

    const modernSignature = req.get("paystack-signature");
    const legacySignature = req.get("x-paystack-signature");

    const {
      webhookSecrets,
      legacySecret
    } = getSignatureConfig();

    if (webhookSecrets.length === 0 && !legacySecret) {
      return res.status(503).json({
        message: "Webhook verification is not configured"
      });
    }

    const validSignature = verifySignature({
      rawBody,
      paystackSignature: modernSignature,
      legacySignature,
      webhookSecrets,
      legacySecret
    });

    if (!validSignature) {
      return res.status(401).json({
        message: "Invalid webhook signature"
      });
    }

    if (!Buffer.isBuffer(rawBody)) {
      return res.status(400).json({
        message: "Invalid webhook body"
      });
    }

    let event;

    try {
      event = JSON.parse(rawBody.toString("utf8"));
    } catch {
      return res.status(400).json({
        message: "Invalid webhook JSON"
      });
    }

    try {
      const result = await processEvent({
        event,
        Purchase: PurchaseModel,
        User: UserModel
      });

      if (result.outcome === "purchase-not-found") {
        return res.status(503).json({
          message: "Purchase record is not available yet"
        });
      }

      return res.sendStatus(200);

    } catch {
      return res.status(500).json({
        message: "Webhook processing failed"
      });
    }
  });

  return router;
}

const router = createPaystackWebhookRouter();

export default router;
