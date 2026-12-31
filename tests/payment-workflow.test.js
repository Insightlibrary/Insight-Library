import test from "node:test";
import assert from "node:assert/strict";
import { createPurchaseAndInitialize } from "../services/paymentWorkflow.js";

function createFakePurchaseModel(options = {}) {
  const records = [];

  class FakePurchase {
    constructor(data) {
      Object.assign(this, data);
    }

    async save() {
      if (options.saveError) throw options.saveError;
      records.push(this);
    }
  }

  return { FakePurchase, records };
}

const purchaseData = {
  userId: "user-123",
  contentId: "content-123",
  amount: 2000,
  currency: "NGN",
  transactionAmount: 2000,
  transactionCurrency: "NGN"
};

const paystackPayload = {
  email: "buyer@example.com",
  amount: 200000,
  currency: "NGN"
};

test("saves the pending purchase before initializing Paystack", async () => {
  const { FakePurchase, records } = createFakePurchaseModel();
  const events = [];

  const result = await createPurchaseAndInitialize({
    Purchase: FakePurchase,
    purchaseData,
    paystackPayload,
    createReference: () => "test-reference-123",
    initializePaystackTransaction: async (payload) => {
      events.push("paystack");
      assert.equal(records.length, 1);
      assert.equal(records[0].status, "pending");
      assert.equal(payload.reference, records[0].paystackReference);

      return {
        status: true,
        data: {
          reference: payload.reference,
          authorization_url: "https://example.test/checkout"
        }
      };
    }
  });

  assert.deepEqual(events, ["paystack"]);
  assert.equal(result.reference, "test-reference-123");
  assert.equal(result.purchase.status, "pending");
  assert.equal(records.length, 1);
});

test("does not contact Paystack if saving the purchase fails", async () => {
  const saveError = new Error("Simulated database failure");
  const { FakePurchase } = createFakePurchaseModel({ saveError });
  let paystackCalled = false;

  await assert.rejects(
    createPurchaseAndInitialize({
      Purchase: FakePurchase,
      purchaseData,
      paystackPayload,
      createReference: () => "test-reference-456",
      initializePaystackTransaction: async () => {
        paystackCalled = true;
      }
    }),
    /Simulated database failure/
  );

  assert.equal(paystackCalled, false);
});

test("preserves the pending purchase when Paystack times out", async () => {
  const { FakePurchase, records } = createFakePurchaseModel();

  await assert.rejects(
    createPurchaseAndInitialize({
      Purchase: FakePurchase,
      purchaseData,
      paystackPayload,
      createReference: () => "test-reference-789",
      initializePaystackTransaction: async () => {
        throw new Error("Simulated provider timeout");
      }
    }),
    /Simulated provider timeout/
  );

  assert.equal(records.length, 1);
  assert.equal(records[0].status, "pending");
  assert.equal(records[0].paystackReference, "test-reference-789");
});

test("rejects a Paystack response with a different reference", async () => {
  const { FakePurchase, records } = createFakePurchaseModel();

  await assert.rejects(
    createPurchaseAndInitialize({
      Purchase: FakePurchase,
      purchaseData,
      paystackPayload,
      createReference: () => "test-reference-abc",
      initializePaystackTransaction: async () => ({
        status: true,
        data: {
          reference: "different-reference",
          authorization_url: "https://example.test/checkout"
        }
      })
    }),
    /does not match the saved purchase/
  );

  assert.equal(records.length, 1);
  assert.equal(records[0].status, "pending");
});
