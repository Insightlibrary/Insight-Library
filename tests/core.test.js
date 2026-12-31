import test from "node:test";
import assert from "node:assert/strict";
import HttpError from "../utils/httpError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { errorHandler, notFoundHandler } from "../middleware/errorHandler.js";

test("HttpError carries an HTTP status and optional details", () => {
  const error = new HttpError(422, "Invalid input", { field: "email" });
  assert.equal(error.statusCode, 422);
  assert.equal(error.message, "Invalid input");
  assert.deepEqual(error.details, { field: "email" });
});

test("asyncHandler forwards rejected promises to next", async () => {
  const expected = new Error("expected failure");
  let received;
  const handler = asyncHandler(async () => { throw expected; });
  await handler({}, {}, (error) => { received = error; });
  assert.equal(received, expected);
});

test("notFoundHandler returns a 404 JSON response", () => {
  const response = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  notFoundHandler({ method: "GET", originalUrl: "/missing" }, response);
  assert.equal(response.statusCode, 404);
  assert.match(response.body.message, /GET \/missing/);
});

test("errorHandler hides internal server error messages", () => {
  const response = { statusCode: 200, body: null, headersSent: false, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  const old = console.error; console.error = () => {};
  try { errorHandler(new Error("database password leaked"), {}, response, () => {}); }
  finally { console.error = old; }
  assert.equal(response.statusCode, 500);
  assert.equal(response.body.message, "An unexpected server error occurred");
  assert.doesNotMatch(JSON.stringify(response.body), /database password/);
});

test("notFoundHandler removes query strings from displayed URLs", () => {
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  notFoundHandler(
    {
      method: "GET",
      originalUrl: "/missing?token=private-secret&email=user@example.com"
    },
    response
  );

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.message, "Route not found: GET /missing");
  assert.doesNotMatch(JSON.stringify(response.body), /private-secret|user@example.com/);
});

test("notFoundHandler redacts long URL path segments", () => {
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  notFoundHandler(
    {
      method: "GET",
      originalUrl: "/download/this-is-a-long-private-token-value"
    },
    response
  );

  assert.equal(
    response.body.message,
    "Route not found: GET /download/[redacted]"
  );
});

test("errorHandler logs safe request metadata without raw error details", () => {
  const response = {
    statusCode: 200,
    body: null,
    headersSent: false,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  const logged = [];
  const oldError = console.error;
  console.error = (...args) => logged.push(args);

  try {
    errorHandler(
      new Error("private database connection information"),
      {
        method: "GET",
        originalUrl: "/api/private?token=private-secret"
      },
      response,
      () => {}
    );
  } finally {
    console.error = oldError;
  }

  const logText = JSON.stringify(logged);

  assert.equal(response.statusCode, 500);
  assert.doesNotMatch(logText, /private database connection information/);
  assert.doesNotMatch(logText, /private-secret/);
  assert.ok(logText.includes("/api/private"));
});
