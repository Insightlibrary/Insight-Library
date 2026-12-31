import test from "node:test";
import assert from "node:assert/strict";
import { markPurchaseSuccessful } from "../services/paymentVerification.js";

const purchaseId = "purchase-123";
const userId = "user-123";

test("atomically changes a pending purchase to successful", async () => {
  let receivedFilter;
  let receivedUpdate;
  let receivedOptions;

  const expectedPurchase = {
    _id: purchaseId,
    contentId: "content-123",
    status: "successful"
  };

  const Purchase = {
    async findOneAndUpdate(filter, update, options) {
      receivedFilter = filter;
      receivedUpdate = update;
      receivedOptions = options;
      return expectedPurchase;
    }
  };

  const result = await markPurchaseSuccessful({
    Purchase,
    purchaseId,
    userId
  });

  assert.equal(result.outcome, "updated");
  assert.equal(result.purchase, expectedPurchase);
  assert.deepEqual(receivedFilter, {
    _id: purchaseId,
    userId,
    status: "pending"
  });
  assert.equal(receivedUpdate.$set.status, "successful");
  assert.equal(receivedUpdate.$set.deliveryStatus, "pending");
  assert.equal(receivedOptions.new, true);
  assert.equal(receivedOptions.runValidators, true);
});

test("recognizes a purchase completed by a concurrent request", async () => {
  const completedPurchase = {
    status: "successful",
    contentId: "content-123"
  };

  let lookupFilter;

  const Purchase = {
    async findOneAndUpdate() {
      return null;
    },
    findOne(filter) {
      lookupFilter = filter;
      return {
        select: async () => completedPurchase
      };
    }
  };

  const result = await markPurchaseSuccessful({
    Purchase,
    purchaseId,
    userId
  });

  assert.equal(result.outcome, "already-successful");
  assert.equal(result.purchase, completedPurchase);
  assert.deepEqual(lookupFilter, {
    _id: purchaseId,
    userId
  });
});

test("returns conflict if the purchase is no longer pending or successful", async () => {
  const Purchase = {
    async findOneAndUpdate() {
      return null;
    },
    findOne() {
      return {
        select: async () => ({
          status: "failed",
          contentId: "content-123"
        })
      };
    }
  };

  const result = await markPurchaseSuccessful({
    Purchase,
    purchaseId,
    userId
  });

  assert.equal(result.outcome, "conflict");
});
