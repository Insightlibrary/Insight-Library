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
