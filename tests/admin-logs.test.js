import test from "node:test";
import assert from "node:assert/strict";
import { fetchAdminLogs } from "../routes/editorialRoutes.js";

test("admin logs return only safe fields and exclude stack traces", async () => {
  const calls = [];
  const createdAt = new Date();

  const storedRows = [
    {
      _id: "log-1",
      level: "error",
      message: "Database password=secret-value",
      method: "get",
      path: "/api/private?token=secret-value",
      statusCode: 500,
      stack: "Sensitive stack trace",
      internalSecret: "must-not-be-returned",
      createdAt
    },
    {
      _id: "log-2",
      level: "warning",
      message: "Private customer information",
      method: "post",
      path: "/api/users/customer@example.com/123456789012345678901234",
      statusCode: 400,
      stack: "Another sensitive stack",
      createdAt
    }
  ];

  const query = {
    select(value) {
      calls.push(["select", value]);
      return this;
    },
    sort(value) {
      calls.push(["sort", value]);
      return this;
    },
    limit(value) {
      calls.push(["limit", value]);
      return this;
    },
    lean() {
      calls.push(["lean"]);
      return Promise.resolve(storedRows);
    }
  };

  const AdminLogModel = {
    find() {
      calls.push(["find"]);
      return query;
    }
  };

  const result = await fetchAdminLogs(AdminLogModel);

  assert.deepEqual(calls, [
    ["find"],
    ["select", "-stack"],
    ["sort", { createdAt: -1 }],
    ["limit", 200],
    ["lean"]
  ]);

  assert.deepEqual(result, [
    {
      level: "error",
      message: "An internal server error occurred.",
      method: "GET",
      path: "/api/private",
      statusCode: 500,
      createdAt
    },
    {
      level: "warning",
      message: "A request or operational event failed.",
      method: "POST",
      path: "/api/users/[redacted]/[redacted]",
      statusCode: 400,
      createdAt
    }
  ]);

  for (const row of result) {
    assert.equal(Object.hasOwn(row, "stack"), false);
    assert.equal(Object.hasOwn(row, "internalSecret"), false);
    assert.equal(Object.hasOwn(row, "_id"), false);
  }

  assert.ok(!JSON.stringify(result).includes("secret-value"));
  assert.ok(!JSON.stringify(result).includes("customer@example.com"));
  assert.ok(!JSON.stringify(result).includes("Sensitive stack"));
});
