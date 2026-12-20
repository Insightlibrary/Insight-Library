import mongoose from "mongoose";

const purchaseSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  contentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Content",
    required: true
  },

  // Original content price
  amount: {
    type: Number,
    required: true
  },

  // Original content currency
  currency: {
    type: String,
    default: "NGN",
    required: true
  },

  // Original/source price and currency
  sourceAmount: {
    type: Number
  },

  sourceCurrency: {
    type: String
  },

  // Actual amount sent to Paystack
  transactionAmount: {
    type: Number
  },

  // Actual currency sent to Paystack
  transactionCurrency: {
    type: String
  },

  // Exchange rate used if conversion was necessary
  exchangeRate: {
    type: Number
  },

  paystackReference: {
    type: String,
    required: true,
    unique: true
  },

  status: {
    type: String,
    enum: ["pending", "successful", "failed"],
    default: "pending"
  },

  paidAt: {
    type: Date
  },

  // Tracks whether the paid file was successfully streamed to the buyer.
  deliveryStatus: { type: String, enum: ["not-paid", "not-tracked", "pending", "delivered", "failed"], default: "not-paid" },
  deliveredAt: Date,
  deliveryError: { type: String, maxlength: 1000, default: "" },

  createdAt: {
    type: Date,
    default: Date.now
  }
});

const Purchase = mongoose.models.Purchase || mongoose.model("Purchase", purchaseSchema);
export default Purchase;
