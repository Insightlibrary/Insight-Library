// Notify IndexNow-compatible search engines (not Google) when a public URL changes.
const SITE = (process.env.FRONTEND_URL || "https://insight-library.pages.dev").replace(/\/$/, "");
const KEY = process.env.INDEXNOW_KEY || "";

export async function submitIndexNow(urls = []) {
  if (!KEY || !urls.length) return { skipped: true, reason: "IndexNow key is not configured" };
  const cleanUrls = [...new Set(urls)].filter((url) => {
    try { const parsed = new URL(url); return parsed.protocol === "https:" && parsed.host === new URL(SITE).host; }
    catch { return false; }
  }).slice(0, 10000);
  if (!cleanUrls.length) return { skipped: true, reason: "No valid URLs to submit" };

  const response = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: cleanUrls }),
    signal: AbortSignal.timeout(5000)
  });
  if (![200, 202].includes(response.status)) {
    console.warn(`IndexNow returned HTTP ${response.status}. Sitemap discovery remains available.`);
    return { submitted: false, status: response.status };
  }
  return { submitted: true, count: cleanUrls.length, status: response.status };
}
