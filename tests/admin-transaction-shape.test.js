import test from "node:test";
import assert from "node:assert/strict";
import { shapeAdminTransaction } from "../services/adminTransactionShape.js";

test("admin transaction keeps useful fields but hides historical delivery error details", () => {
  const result = shapeAdminTransaction({
    _id: "purchase-123",
    userId: { name: "Buyer", email: "buyer@example.com" },
    contentId: { title: "Digital resource" },
    paystackReference: "ref-12345678",
    transactionAmount: 2500,
    transactionCurrency: "NGN",
    status: "successful",
    deliveryStatus: "failed",
    deliveryError: "Sensitive B2 endpoint and provider credentials",
    createdAt: new Date("2026-12-31T10:00:00Z"),
    paidAt: new Date("2026-12-31T10:01:00Z")
  });

  assert.equal(result.buyer, "Buyer");
  assert.equal(result.email, "buyer@example.com");
  assert.equal(result.content, "Digital resource");
  assert.equal(result.reference, "ref-12345678");
  assert.equal(result.amount, 2500);
  assert.equal(result.currency, "NGN");
  assert.equal(result.status, "successful");
  assert.equal(result.deliveryStatus, "failed");
  assert.equal(
    result.deliveryError,
    "Delivery failed. Investigate server logs."
  );
  assert.equal(
    JSON.stringify(result).includes("Sensitive B2 endpoint"),
    false
  );
  assert.equal("stack" in result, false);
});

test("admin transaction does not expose delivery error text for non-failed deliveries", () => {
  const result = shapeAdminTransaction({
    _id: "purchase-456",
    status: "successful",
    deliveryStatus: "delivered",
    deliveryError: "Old internal error text"
  });

  assert.equal(result.deliveryStatus, "delivered");
  assert.equal(result.deliveryError, "");
});

test("admin transaction supplies existing fallback delivery statuses", () => {
  const pending = shapeAdminTransaction({
    _id: "purchase-789",
    status: "pending"
  });

  const successful = shapeAdminTransaction({
    _id: "purchase-790",
    status: "successful"
  });

  assert.equal(pending.deliveryStatus, "not-paid");
  assert.equal(successful.deliveryStatus, "not-tracked");
});
