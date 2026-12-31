import test from "node:test";
import assert from "node:assert/strict";

import {
  processPaystackChargeSuccess
} from "../services/paystackWebhookProcessor.js";

function createMocks(overrides = {}) {
  const purchase = {
    _id: "purchase-123",
    userId: "user-123",
    transactionAmount: 50,
    transactionCurrency: "NGN"
  };

  const user = { email: "buyer@example.com" };

  const calls = {
    purchaseQuery: null,
    userId: null,
    successArgs: null
  };

  const Purchase = {
    async findOne(query) {
      calls.purchaseQuery = query;
      return overrides.purchase === undefined
        ? purchase
        : overrides.purchase;
    }
  };

  const User = {
    findById(id) {
      calls.userId = id;
      return {
        async select() {
          return overrides.user === undefined
            ? user
            : overrides.user;
        }
      };
    }
  };

  async function markSuccessful(args) {
    calls.successArgs = args;
    return overrides.successResult || {
      outcome: "updated",
      purchase
    };
  }

  const event = {
    event: "charge.success",
    data: {
      reference: "TEST-REFERENCE-123",
      status: "success",
      amount: 5000,
      currency: "NGN",
      customer: {
        email: "buyer@example.com"
      }
    }
  };

  return {
    Purchase,
    User,
    event,
    calls,
    markSuccessful
  };
}

test("marks a matching pending purchase successful", async () => {
  const mocks = createMocks();

  const result = await processPaystackChargeSuccess(mocks);

  assert.equal(result.outcome, "updated");
  assert.equal(mocks.calls.purchaseQuery.paystackReference, "TEST-REFERENCE-123");
  assert.equal(mocks.calls.successArgs.purchaseId, "purchase-123");
  assert.equal(mocks.calls.successArgs.userId, "user-123");
});

test("ignores events other than charge.success", async () => {
  const mocks = createMocks();
  mocks.event.event = "transfer.success";

  const result = await processPaystackChargeSuccess(mocks);

  assert.equal(result.outcome, "ignored");
  assert.equal(mocks.calls.purchaseQuery, null);
});

test("rejects an invalid reference", async () => {
  const mocks = createMocks();
  mocks.event.data.reference = "../invalid";

  const result = await processPaystackChargeSuccess(mocks);

  assert.equal(result.outcome, "invalid-event");
  assert.equal(mocks.calls.purchaseQuery, null);
});

test("rejects a non-successful transaction", async () => {
  const mocks = createMocks();
  mocks.event.data.status = "failed";

  const result = await processPaystackChargeSuccess(mocks);

  assert.equal(result.outcome, "invalid-event");
});

test("does not mark a purchase successful when the amount differs", async () => {
  const mocks = createMocks();
  mocks.event.data.amount = 4999;

  const result = await processPaystackChargeSuccess(mocks);

  assert.equal(result.outcome, "amount-mismatch");
  assert.equal(mocks.calls.successArgs, null);
});

test("does not mark a purchase successful when the currency differs", async () => {
  const mocks = createMocks();
  mocks.event.data.currency = "USD";

  const result = await processPaystackChargeSuccess(mocks);

  assert.equal(result.outcome, "currency-mismatch");
  assert.equal(mocks.calls.successArgs, null);
});

test("does not mark a purchase successful when the customer differs", async () => {
  const mocks = createMocks();
  mocks.event.data.customer.email = "attacker@example.com";

  const result = await processPaystackChargeSuccess(mocks);

  assert.equal(result.outcome, "customer-mismatch");
  assert.equal(mocks.calls.successArgs, null);
});

test("returns purchase-not-found for an unknown reference", async () => {
  const mocks = createMocks({ purchase: null });

  const result = await processPaystackChargeSuccess(mocks);

  assert.equal(result.outcome, "purchase-not-found");
  assert.equal(mocks.calls.userId, null);
});

test("recognizes an already successful purchase without crediting it again", async () => {
  const mocks = createMocks({
    successResult: { outcome: "already-successful" }
  });

  const result = await processPaystackChargeSuccess(mocks);

  assert.equal(result.outcome, "already-successful");
});
