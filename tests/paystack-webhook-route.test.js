import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { verifyPaystackWebhookSignature } from "../services/paystackWebhookSignature.js";
import { processPaystackChargeSuccess } from "../services/paystackWebhookProcessor.js";
import { createServer } from "node:http";

import {
  createPaystackWebhookRouter
} from "../routes/paystackWebhookRoutes.js";

async function withWebhook({
  verifySignature = () => true,
  processEvent = async () => ({ outcome: "updated" }),
  getSignatureConfig = () => ({
    webhookSecrets: ["test-secret"],
    legacySecret: undefined
  })
} = {}, run) {
  const app = express();

  app.use(
    "/webhook",
    express.raw({ type: "application/json", limit: "100kb" }),
    createPaystackWebhookRouter({
      verifySignature,
      processEvent,
      getSignatureConfig
    })
  );

  const server = createServer(app);

  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));

  const address = server.address();
  const url = `http://127.0.0.1:${address.port}/webhook`;

  try {
    await run(url);
  } finally {
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
}

async function send(url, body = '{"event":"charge.success"}') {
  return fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "paystack-signature": "test-signature"
    },
    body
  });
}

test("valid signature and successful processing return 200", async () => {
  await withWebhook({}, async url => {
    const response = await send(url);

    assert.equal(response.status, 200);
  });
});

test("invalid signature returns 401", async () => {
  await withWebhook({
    verifySignature: () => false
  }, async url => {
    const response = await send(url);

    assert.equal(response.status, 401);
  });
});

test("malformed JSON returns 400 after signature verification", async () => {
  await withWebhook({}, async url => {
    const response = await send(url, "{invalid-json");

    assert.equal(response.status, 400);
  });
});

test("missing purchase returns 503 for provider retry", async () => {
  await withWebhook({
    processEvent: async () => ({
      outcome: "purchase-not-found"
    })
  }, async url => {
    const response = await send(url);

    assert.equal(response.status, 503);
  });
});

test("processing failure returns 500", async () => {
  await withWebhook({
    processEvent: async () => {
      throw new Error("Private test failure");
    }
  }, async url => {
    const response = await send(url);

    assert.equal(response.status, 500);
  });
});

test("already successful duplicate event returns 200", async () => {
  await withWebhook({
    processEvent: async () => ({
      outcome: "already-successful"
    })
  }, async url => {
    const response = await send(url);

    assert.equal(response.status, 200);
  });
});

test("missing signing configuration returns 503", async () => {
  await withWebhook({
    getSignatureConfig: () => ({
      webhookSecrets: [],
      legacySecret: undefined
    })
  }, async url => {
    const response = await send(url);

    assert.equal(response.status, 503);
  });
});

test("processor receives the original raw request body", async () => {
  const expectedBody = '{"event":"charge.success","amount":5000}';

  await withWebhook({
    processEvent: async ({ event }) => {
      assert.equal(event.amount, 5000);
      return { outcome: "updated" };
    }
  }, async url => {
    const response = await send(url, expectedBody);

    assert.equal(response.status, 200);
  });
});

import { createHmac } from "node:crypto";

test("real timestamped HMAC signature succeeds through the HTTP route", async () => {
  const secret = "integration-test-secret";
  const timestamp = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({
    event: "charge.success",
    data: { reference: "integration-test-reference" }
  });

  const digest = createHmac("sha512", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");

  const signature = `t=${timestamp},v1=test-key:${digest}`;

  await withWebhook({
    verifySignature: verifyPaystackWebhookSignature,
    getSignatureConfig: () => ({
      webhookSecrets: [secret],
      legacySecret: undefined
    }),
    processEvent: async () => ({ outcome: "updated" })
  }, async url => {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "paystack-signature": signature
      },
      body
    });

    assert.equal(response.status, 200);
  });
});

test("real stale HMAC signature is rejected through the HTTP route", async () => {
  const secret = "integration-test-secret";
  const timestamp = Math.floor(Date.now() / 1000) - 600;
  const body = '{"event":"charge.success"}';

  const digest = createHmac("sha512", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");

  const signature = `t=${timestamp},v1=test-key:${digest}`;

  await withWebhook({
    verifySignature: verifyPaystackWebhookSignature,
    getSignatureConfig: () => ({
      webhookSecrets: [secret],
      legacySecret: undefined
    })
  }, async url => {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "paystack-signature": signature
      },
      body
    });

    assert.equal(response.status, 401);
  });
});

test("signed Paystack ping is acknowledged without database access", async () => {
  const secret = "integration-test-secret";
  const timestamp = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({ event: "ping" });

  const digest = createHmac("sha512", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");

  await withWebhook({
    verifySignature: verifyPaystackWebhookSignature,
    getSignatureConfig: () => ({
      webhookSecrets: [secret],
      legacySecret: undefined
    }),
    processEvent: processPaystackChargeSuccess,
    PurchaseModel: {
      findOne() {
        throw new Error("Ping must not access purchases");
      }
    },
    UserModel: {
      findOne() {
        throw new Error("Ping must not access users");
      }
    }
  }, async url => {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "paystack-signature": `t=${timestamp},v1=test-key:${digest}`
      },
      body
    });

    assert.equal(response.status, 200);
  });
});

test("real HTTP signature accepts both signatures during secret rotation", async () => {
  const oldSecret = "old-integration-secret";
  const newSecret = "new-integration-secret";
  const timestamp = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({ event: "charge.success" });

  const oldDigest = createHmac("sha512", oldSecret)
    .update(`${timestamp}.${body}`)
    .digest("hex");

  const newDigest = createHmac("sha512", newSecret)
    .update(`${timestamp}.${body}`)
    .digest("hex");

  const signature = [
    `t=${timestamp}`,
    `v1=old-key:${oldDigest}`,
    `v1=new-key:${newDigest}`
  ].join(",");

  await withWebhook({
    verifySignature: verifyPaystackWebhookSignature,
    getSignatureConfig: () => ({
      webhookSecrets: [newSecret, oldSecret],
      legacySecret: undefined
    })
  }, async url => {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "paystack-signature": signature
      },
      body
    });

    assert.equal(response.status, 200);
  });
});
