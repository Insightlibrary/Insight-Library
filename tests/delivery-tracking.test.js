import test from "node:test";
import assert from "node:assert/strict";
import {
  markDeliveryFailed,
  markDeliveryCompleted
} from "../services/deliveryTracking.js";

test("delivery failure updates only the exact purchase without storing raw errors", async () => {
  let receivedFilter;
  let receivedUpdate;

  const Purchase = {
    async updateOne(filter, update) {
      receivedFilter = filter;
      receivedUpdate = update;
      return { modifiedCount: 1 };
    }
  };

  await markDeliveryFailed({
    Purchase,
    purchaseId: "purchase-123",
    userId: "user-123",
    error: new Error("Sensitive provider details")
  });

  assert.deepEqual(receivedFilter, {
    _id: "purchase-123",
    userId: "user-123",
    status: "successful",
    deliveryStatus: { $ne: "delivered" }
  });

  assert.equal(receivedUpdate.$set.deliveryStatus, "failed");
  assert.equal(
    receivedUpdate.$set.deliveryError,
    "Private file retrieval or streaming failed."
  );
  assert.equal(
    receivedUpdate.$set.deliveryError.includes("Sensitive provider details"),
    false
  );
});

test("delivery completion updates only the exact purchase", async () => {
  let receivedFilter;
  let receivedUpdate;

  const Purchase = {
    async updateOne(filter, update) {
      receivedFilter = filter;
      receivedUpdate = update;
      return { modifiedCount: 1 };
    }
  };

  await markDeliveryCompleted({
    Purchase,
    purchaseId: "purchase-456",
    userId: "user-123"
  });

  assert.deepEqual(receivedFilter, {
    _id: "purchase-456",
    userId: "user-123",
    status: "successful"
  });

  assert.equal(receivedUpdate.$set.deliveryStatus, "delivered");
  assert.ok(receivedUpdate.$set.deliveredAt instanceof Date);
  assert.equal(receivedUpdate.$set.deliveryError, "");
});
