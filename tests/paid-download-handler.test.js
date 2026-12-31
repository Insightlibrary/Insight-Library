import test from "node:test";
import assert from "node:assert/strict";
import { createPaidDownloadHandler } from "../services/paidDownloadHandler.js";

function setup(overrides = {}) {
  const calls = {
    purchase: [],
    content: [],
    failed: [],
    completed: [],
    streamed: false
  };

  const purchase = { _id: "purchase-123" };
  const content = {
    fileUrl: "private/resources/example.pdf"
  };

  const dependencies = {
    Purchase: {
      async findOne(query) {
        calls.purchase.push(query);
        return purchase;
      }
    },
    Content: {
      async findOne(query) {
        calls.content.push(query);
        return content;
      }
    },
    async getPrivateObject(fileUrl) {
      assert.equal(fileUrl, content.fileUrl);
      return {
        Body: "fake-file-stream",
        ContentType: "application/pdf"
      };
    },
    async markDeliveryFailed(args) {
      calls.failed.push(args);
    },
    async markDeliveryCompleted(args) {
      calls.completed.push(args);
    },
    async streamFile(body, response) {
      calls.streamed = true;
      assert.equal(body, "fake-file-stream");
      assert.equal(response, res);
    },
    ...overrides
  };

  const res = {
    headers: {},
    statusCode: null,
    body: null,
    attachmentName: null,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    attachment(name) {
      this.attachmentName = name;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  const req = {
    params: { contentId: "content-123" },
    user: { id: "user-456" }
  };

  return {
    calls,
    req,
    res,
    handler: createPaidDownloadHandler(dependencies)
  };
}

test("paid download streams the purchased file and marks delivery completed", async () => {
  const { calls, req, res, handler } = setup();

  await handler(req, res);

  assert.equal(calls.streamed, true);
  assert.equal(res.headers["Content-Type"], "application/pdf");
  assert.equal(res.headers["X-Content-Type-Options"], "nosniff");
  assert.equal(res.attachmentName, "example.pdf");
  assert.equal(calls.completed.length, 1);
  assert.equal(calls.failed.length, 0);
  assert.equal(typeof calls.completed[0].Purchase.findOne, "function");
  assert.equal(calls.completed[0].purchaseId, "purchase-123");
  assert.equal(calls.completed[0].userId, "user-456");
});

test("download rejects users without a successful purchase", async () => {
  const { calls, req, res, handler } = setup({
    Purchase: {
      async findOne(query) {
        calls.purchase.push(query);
        return null;
      }
    }
  });

  await handler(req, res);

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.message, "You have not purchased this content");
  assert.equal(calls.content.length, 0);
  assert.equal(calls.streamed, false);
});

test("missing content returns 404 without retrieving a private file", async () => {
  const { calls, req, res, handler } = setup({
    Content: {
      async findOne(query) {
        calls.content.push(query);
        return null;
      }
    },
    async getPrivateObject() {
      assert.fail("Private file should not be retrieved");
    }
  });

  await handler(req, res);

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.message, "Content not found");
  assert.equal(calls.streamed, false);
  assert.equal(calls.failed.length, 0);
});

test("private file retrieval failure marks the exact purchase as failed", async () => {
  const { calls, req, res, handler } = setup({
    async getPrivateObject() {
      throw new Error("Private storage unavailable");
    }
  });

  await assert.rejects(
    handler(req, res),
    /Private storage unavailable/
  );

  assert.equal(calls.failed.length, 1);
  assert.equal(calls.failed[0].purchaseId, "purchase-123");
  assert.equal(calls.failed[0].userId, "user-456");
  assert.equal(calls.completed.length, 0);
});

test("streaming failure marks the exact purchase as failed", async () => {
  const { calls, req, res, handler } = setup({
    async streamFile() {
      throw new Error("Stream interrupted");
    }
  });

  await assert.rejects(
    handler(req, res),
    /Stream interrupted/
  );

  assert.equal(calls.failed.length, 1);
  assert.equal(calls.failed[0].purchaseId, "purchase-123");
  assert.equal(calls.failed[0].userId, "user-456");
  assert.equal(calls.completed.length, 0);
});

test("delivery completion failure does not incorrectly mark a streamed file as failed", async () => {
  const { calls, req, res, handler } = setup({
    async markDeliveryCompleted() {
      throw new Error("Tracking database unavailable");
    }
  });

  await assert.rejects(
    handler(req, res),
    /Tracking database unavailable/
  );

  assert.equal(calls.streamed, true);
  assert.equal(calls.failed.length, 0);
});
