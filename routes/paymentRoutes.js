import { pipeline } from "node:stream/promises";
import express from "express";
import getExchangeRate from "../config/exchangeRates.js";


import Content from "../models/Content.js";
import Purchase from "../models/Purchase.js";
import User from "../models/User.js";
import { initializePaystackTransaction, verifyPaystackTransaction } from "../services/paystackService.js";
import { getPrivateObject } from "../services/b2StorageService.js";
import auth from "../middleware/auth.js";
const router = express.Router();
const supportedBuyerCurrencies = [
  "NGN",
  "USD",
  "GBP",
  "EUR",
  "CAD",
  "AUD",
  "ZAR"
];

const paystackCurrencies = [
  "NGN",
  "USD"
];

router.post("/initialize", auth, async (req, res) => {
  try {
    const {
  contentId,
  buyerCurrency
} = req.body;

const userId = req.user.id;
if (
  !buyerCurrency ||
  !supportedBuyerCurrencies.includes(
    buyerCurrency
  )
) {
  return res.status(400).json({
    message:
      "This buyer currency is not supported"
  });
}

if (
  !paystackCurrencies.includes(
    buyerCurrency
  )
) {
  return res.status(400).json({
    message:
      "This currency is not currently available for Paystack checkout"
  });
}

const user = await User.findById(userId);

if (!user) {
  return res.status(404).json({
    message: "User not found"
  });
}
    // Check required information
    if (!contentId) {
  return res.status(400).json({
    message: "contentId is required"
  });
}

    // Find the selected content in MongoDB
    const content = await Content.findOne({ _id: contentId, isDeleted: { $ne: true } });

    if (!content) {
      return res.status(404).json({
        message: "Content not found"
      });
    }
    
    if (content.contentType === "free") {
  return res.status(400).json({
    message: "Free content does not require payment"
  });
}

    // Convert naira to kobo for Paystack
    const originalPrice =
  Number(content.price);

const originalCurrency =
  content.priceCurrency || "NGN";
  
  let transactionAmount =
  originalPrice;

let exchangeRate = 1;

if (
  originalCurrency !== buyerCurrency
) {

  exchangeRate =
    await getExchangeRate(
      originalCurrency,
      buyerCurrency
    );

  transactionAmount =
    originalPrice *
    exchangeRate;

}

if (
  !Number.isFinite(transactionAmount) ||
  transactionAmount <= 0
) {

  return res.status(400).json({
    message:
      "Invalid transaction amount"
  });

}
const paystackAmount =
  Math.round(
    transactionAmount * 100
  );
  transactionAmount =
  paystackAmount / 100;
  
  const paystackMinimums = {
  NGN: 50,
  USD: 2
};

if (
  transactionAmount <
  paystackMinimums[buyerCurrency]
) {
  return res.status(400).json({
    message:
      `The minimum Paystack payment in ${buyerCurrency} is ${paystackMinimums[buyerCurrency]}`
  });
}

    // Initialize Paystack payment
const paystackData = await initializePaystackTransaction({
  email: user.email,
  amount: paystackAmount,
  currency: buyerCurrency,
  callback_url: process.env.PAYSTACK_CALLBACK_URL || "https://insightlibrary.github.io/Insight-Library/payment-success.html"
});

// Save the purchase as pending
const purchase = new Purchase({

  userId:
    userId,

  contentId:
    content._id,

  // Original/source price
  amount:
    originalPrice,

  currency:
    originalCurrency,

  sourceAmount:
    originalPrice,

  sourceCurrency:
    originalCurrency,

  // Actual amount sent to Paystack
  transactionAmount:
    transactionAmount,

  transactionCurrency:
    buyerCurrency,

  exchangeRate:
    exchangeRate,

  paystackReference:
    paystackData.data.reference,

  status:
    "pending"

});

await purchase.save();


    res.json({
      message: "Payment initialized successfully",
      content: {
        id: content._id,
        title: content.title,
        price: content.price
      },
      payment: paystackData
    });

  } catch (error) {
    throw error;
  }
});


router.get("/verify/:reference", auth, async (req, res) => {
  try {
    const { reference } = req.params;

    if (!/^[A-Za-z0-9_-]{8,120}$/.test(reference)) {
      return res.status(400).json({ message: "Invalid payment reference" });
    }

    const purchase = await Purchase.findOne({ paystackReference: reference, userId: req.user.id });
    if (!purchase) return res.status(404).json({ message: "Purchase not found" });
    if (purchase.status === "successful") {
      return res.json({ message: "Payment already verified", reference, status: "success", contentId: purchase.contentId });
    }

    const transaction = await verifyPaystackTransaction(reference);

    if (transaction.reference !== reference) {
      return res.status(400).json({ message: "Payment reference mismatch" });
    }

    // Check whether the payment was successful
    if (transaction.status !== "success") {
      return res.status(400).json({
        message: "Payment was not successful",
        status: transaction.status
      });
    }


// Check that the amount paid matches the purchase amount
if (
  transaction.amount !==
  Math.round(
    purchase.transactionAmount * 100
  )
) {
  return res.status(400).json({
    message:
      "Payment amount mismatch"
  });
}

const payer = await User.findById(req.user.id).select("email");
if (!payer || !transaction.customer?.email || transaction.customer.email.toLowerCase() !== payer.email.toLowerCase()) {
  return res.status(400).json({ message: "Payment customer mismatch" });
}

if (
  transaction.currency !==
  purchase.transactionCurrency
) {
  return res.status(400).json({
    message:
      "Payment currency mismatch"
  });
}

// Mark the purchase as successful
purchase.status = "successful";
purchase.paidAt = new Date();
purchase.deliveryStatus = "pending";
purchase.deliveryError = "";

await purchase.save();


    res.json({
      message: "Payment verified successfully",
      reference: transaction.reference,
      amount: transaction.amount,
      status: transaction.status,
      contentId: purchase.contentId
    });

  } catch (error) {
    throw error;
  }
});

// PROTECTED CONTENT DOWNLOAD
router.get("/download/:contentId", auth, async (req, res) => {
  try {
    const { contentId } = req.params;

    // Check that this user successfully purchased this content
    const purchase = await Purchase.findOne({
      userId: req.user.id,
      contentId: contentId,
      status: "successful"
    });

    if (!purchase) {
      return res.status(403).json({
        message: "You have not purchased this content"
      });
    }

    // Find the content
    const content = await Content.findOne({ _id: contentId, isDeleted: { $ne: true } });

    if (!content) {
      return res.status(404).json({
        message: "Content not found"
      });
    }

    // Stream the private object from Backblaze through the API.
    const file = await getPrivateObject(content.fileUrl);
    res.setHeader("Content-Type", file.ContentType || "application/octet-stream");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.attachment(content.fileUrl.split("/").pop() || "Insight-Library-content");
    await pipeline(file.Body, res);
    purchase.deliveryStatus = "delivered";
    purchase.deliveredAt = new Date();
    purchase.deliveryError = "";
    await purchase.save();

  } catch (error) {
    // Payment may be successful even when file delivery fails; retain that distinction.
    await Purchase.updateOne({ userId: req.user.id, contentId: req.params.contentId, status: "successful" }, { $set: { deliveryStatus: "failed", deliveryError: String(error.message || "File delivery failed").slice(0, 1000) } }).catch(() => {});
    throw error;
  }
});

// FREE CONTENT DOWNLOAD
router.get("/download-free/:contentId", async (req, res) => {
  try {
    const { contentId } = req.params;

    // Find the content
    const content = await Content.findOne({
      _id: contentId,
      contentType: "free",
      $or: [
        { isDeleted: false },
        { isDeleted: { $exists: false } }
      ]
    });

    if (!content) {
      return res.status(404).json({
        message: "Free content not found"
      });
    }

    // Get the file directly from Backblaze B2
    const file = await getPrivateObject(content.fileUrl);

    // Get the original filename from the B2 file path
    const fileName =
      content.fileUrl.split("/").pop() ||
      "Insight-Library-content";

    // Tell the browser to download the file
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.attachment(fileName);
    if (file.ContentType) res.setHeader("Content-Type", file.ContentType);
    await pipeline(file.Body, res);

  } catch (error) {
    throw error;
  }
});

// GET USER'S SUCCESSFUL PURCHASES
router.get("/my-purchases", auth, async (req, res) => {
  try {
    const purchases = await Purchase.find({
      userId: req.user.id,
      status: "successful"
    }).select("contentId");

    res.json(purchases);

  } catch (error) {
    throw error;
  }
});
export default router;
