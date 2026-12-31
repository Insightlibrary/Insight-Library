import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

import {
  verifyPaystackWebhookSignature
} from "../services/paystackWebhookSignature.js";

const nowSeconds = 1767000000;
const rawBody = Buffer.from(
  '{"event":"charge.success","data":{"reference":"TEST-123","amount":5000}}'
);

const webhookSecret = "whsec_test_only_secret";
const legacySecret = "sk_test_only_secret";

function modernSignature(body, secret, timestamp, keyId = "whk_test") {
  const signature = createHmac("sha512", secret)
    .update(`${timestamp}.`)
    .update(body)
    .digest("hex");

  return `t=${timestamp},v1=${keyId}:${signature}`;
}

function legacySignature(body, secret) {
  return createHmac("sha512", secret)
    .update(body)
    .digest("hex");
}

test("accepts a valid modern timestamped signature", () => {
  assert.equal(
    verifyPaystackWebhookSignature({
      rawBody,
      paystackSignature: modernSignature(
        rawBody,
        webhookSecret,
        nowSeconds
      ),
      webhookSecrets: [webhookSecret],
      nowSeconds
    }),
    true
  );
});

test("rejects a modified request body", () => {
  assert.equal(
    verifyPaystackWebhookSignature({
      rawBody: Buffer.from("modified body"),
      paystackSignature: modernSignature(
        rawBody,
        webhookSecret,
        nowSeconds
      ),
      webhookSecrets: [webhookSecret],
      nowSeconds
    }),
    false
  );
});

test("rejects a timestamp older than 300 seconds", () => {
  assert.equal(
    verifyPaystackWebhookSignature({
      rawBody,
      paystackSignature: modernSignature(
        rawBody,
        webhookSecret,
        nowSeconds - 301
      ),
      webhookSecrets: [webhookSecret],
      nowSeconds
    }),
    false
  );
});

test("rejects a timestamp more than 300 seconds in the future", () => {
  assert.equal(
    verifyPaystackWebhookSignature({
      rawBody,
      paystackSignature: modernSignature(
        rawBody,
        webhookSecret,
        nowSeconds + 301
      ),
      webhookSecrets: [webhookSecret],
      nowSeconds
    }),
    false
  );
});

test("accepts a matching signature during secret rotation", () => {
  const oldSecret = "whsec_old_test_secret";
  const newSecret = "whsec_new_test_secret";

  const header = [
    modernSignature(rawBody, oldSecret, nowSeconds).split(",")[1],
    modernSignature(rawBody, newSecret, nowSeconds).split(",")[1]
  ].join(",");

  assert.equal(
    verifyPaystackWebhookSignature({
      rawBody,
      paystackSignature: `t=${nowSeconds},${header}`,
      webhookSecrets: [oldSecret, newSecret],
      nowSeconds
    }),
    true
  );
});

test("accepts the legacy signature when the modern header is absent", () => {
  assert.equal(
    verifyPaystackWebhookSignature({
      rawBody,
      legacySignature: legacySignature(rawBody, legacySecret),
      legacySecret
    }),
    true
  );
});

test("does not fall back to legacy when modern signature is present but invalid", () => {
  assert.equal(
    verifyPaystackWebhookSignature({
      rawBody,
      paystackSignature: "t=invalid,v1=whk_test:invalid",
      legacySignature: legacySignature(rawBody, legacySecret),
      webhookSecrets: [webhookSecret],
      legacySecret,
      nowSeconds
    }),
    false
  );
});

test("rejects a non-Buffer request body", () => {
  assert.equal(
    verifyPaystackWebhookSignature({
      rawBody: JSON.stringify({ event: "charge.success" }),
      legacySignature: legacySignature(rawBody, legacySecret),
      legacySecret
    }),
    false
  );
});

test("rejects a missing signing secret", () => {
  assert.equal(
    verifyPaystackWebhookSignature({
      rawBody,
      paystackSignature: modernSignature(
        rawBody,
        webhookSecret,
        nowSeconds
      ),
      webhookSecrets: [],
      nowSeconds
    }),
    false
  );
});
