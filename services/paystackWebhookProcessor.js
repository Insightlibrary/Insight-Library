import { markPurchaseSuccessful } from "./paymentVerification.js";

const REFERENCE_PATTERN = /^[A-Za-z0-9_-]{8,120}$/;

export async function processPaystackChargeSuccess({
  event,
  Purchase,
  User,
  markSuccessful = markPurchaseSuccessful
}) {
  if (event?.event !== "charge.success") {
    return { outcome: "ignored" };
  }

  const data = event.data;

  if (
    !data ||
    typeof data !== "object" ||
    !REFERENCE_PATTERN.test(data.reference || "") ||
    data.status !== "success"
  ) {
    return { outcome: "invalid-event" };
  }

  const amount = Number(data.amount);

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return { outcome: "invalid-event" };
  }

  if (
    typeof data.currency !== "string" ||
    typeof data.customer?.email !== "string" ||
    !data.customer.email.trim()
  ) {
    return { outcome: "invalid-event" };
  }

  const purchase = await Purchase.findOne({
    paystackReference: data.reference
  });

  if (!purchase) {
    return { outcome: "purchase-not-found" };
  }

  const expectedAmount = Math.round(
    Number(purchase.transactionAmount) * 100
  );

  if (
    !Number.isSafeInteger(expectedAmount) ||
    expectedAmount <= 0 ||
    amount !== expectedAmount
  ) {
    return { outcome: "amount-mismatch" };
  }

  if (
    data.currency.toUpperCase() !==
    String(purchase.transactionCurrency || "").toUpperCase()
  ) {
    return { outcome: "currency-mismatch" };
  }

  const user = await User.findById(purchase.userId).select("email");

  if (
    !user?.email ||
    user.email.trim().toLowerCase() !==
    data.customer.email.trim().toLowerCase()
  ) {
    return { outcome: "customer-mismatch" };
  }

  const result = await markSuccessful({
    Purchase,
    purchaseId: purchase._id,
    userId: purchase.userId
  });

  if (
    result?.outcome !== "updated" &&
    result?.outcome !== "already-successful"
  ) {
    return { outcome: "purchase-state-conflict" };
  }

  return {
    outcome: result.outcome,
    purchaseId: String(purchase._id)
  };
}
