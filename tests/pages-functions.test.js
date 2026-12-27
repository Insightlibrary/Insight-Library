import test from "node:test";
import assert from "node:assert/strict";
import { onRequest as articleRequest } from "../functions/articles/[slug].js";
import { onRequest as sitemapRequest } from "../functions/sitemap.xml.js";

test("article Pages Function returns complete SEO HTML for a published article", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    title: "Learning JavaScript", slug: "learning-javascript", excerpt: "A beginner guide.",
    bodyHtml: "<p>Article body</p>", type: "article", publishedAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-02T00:00:00.000Z"
  }), { status: 200, headers: { "Content-Type": "application/json" } });
  try {
    const response = await articleRequest({ params: { slug: "learning-javascript" } });
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/html/);
    assert.match(html, /<title>Learning JavaScript \| Insight Library<\/title>/);
    assert.match(html, /property="og:title"/);
    assert.match(html, /application\/ld\+json/);
    assert.match(html, /Article body/);
    assert.match(html, /rel="canonical"/);
  } finally { globalThis.fetch = originalFetch; }
});

test("article Pages Function rejects malformed slugs", async () => {
  const response = await articleRequest({ params: { slug: "../admin" } });
  assert.equal(response.status, 404);
});

test("sitemap includes published article URLs", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify([{ slug: "learn-js", updatedAt: "2026-12-01T00:00:00.000Z" }]), { status: 200 });
  try {
    const response = await sitemapRequest();
    const xml = await response.text();
    assert.equal(response.status, 200);
    assert.match(xml, /sitemaps\.org\/schemas\/sitemap/);
    assert.match(xml, /\/articles\/learn-js\//);
  } finally { globalThis.fetch = originalFetch; }
});

import { onRequest as resourceRequest } from "../functions/content.html.js";

const RESOURCE_ID = "6b131f0d61b8390903aed0e4";

function resourceContext(id = RESOURCE_ID) {
  return {
    request: new Request(`https://insight-library.pages.dev/content.html${id ? `?id=${id}` : ""}`),
    next: async () => new Response("Original static content", { status: 200 })
  };
}

test("resource function falls back to static page when no ID is supplied", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("Fetch should not run");
  };

  try {
    const response = await resourceRequest(resourceContext(null));
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "Original static content");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("resource function rejects malformed IDs", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("Fetch should not run");
  };

  try {
    const response = await resourceRequest(resourceContext("invalid-id"));
    assert.equal(response.status, 404);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("resource function returns 404 for a missing resource", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("Not found", { status: 404 });

  try {
    const response = await resourceRequest(resourceContext());
    assert.equal(response.status, 404);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("resource function generates SEO HTML without exposing private download URLs", async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async () => new Response(JSON.stringify({
    _id: RESOURCE_ID,
    title: "JavaScript Masterclass",
    description: "A practical guide to learning JavaScript.",
    contentType: "paid",
    price: 2000,
    priceCurrency: "NGN",
    fileUrl: "https://private-storage.example/private-resource.pdf",
    coverImageUrl: `/api/contents/${RESOURCE_ID}/cover`,
    previewEnabled: true,
    previewFileUrl: `/api/contents/${RESOURCE_ID}/preview`
  }), { status: 200, headers: { "Content-Type": "application/json" } });

  try {
    const response = await resourceRequest(resourceContext());
    const html = await response.text();

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/html/);
    assert.match(html, /<title>JavaScript Masterclass \| Insight Library<\/title>/);
    assert.match(html, /A practical guide to learning JavaScript/);
    assert.match(html, /rel="canonical"/);
    assert.match(html, /property="og:title"/);
    assert.match(html, /application\/ld\+json/);
    assert.match(html, /View Resource Preview/);
    assert.match(html, /content\.js/);
    assert.doesNotMatch(html, /private-resource\.pdf/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("resource function escapes unsafe HTML in titles and descriptions", async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async () => new Response(JSON.stringify({
    _id: RESOURCE_ID,
    title: '<script>alert("title")</script>',
    description: 'Research & development <script>alert("description")</script>',
    contentType: "free",
    price: 0,
    priceCurrency: "NGN"
  }), { status: 200, headers: { "Content-Type": "application/json" } });

  try {
    const response = await resourceRequest(resourceContext());
    const html = await response.text();

    assert.equal(response.status, 200);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /Research &amp; development/);
    assert.doesNotMatch(html, /<script>alert\("title"\)<\/script>/);
    assert.match(html, /<strong>Price:<\/strong> Free/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
