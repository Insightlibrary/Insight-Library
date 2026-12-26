const API = "https://insight-library.onrender.com/api/editorial/read/";
const SITE = "https://insight-library.pages.dev";
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const absolute = value => value ? (/^https?:\/\//i.test(value) ? value : `https://insight-library.onrender.com${value.startsWith("/") ? "" : "/"}${value}`) : `${SITE}/insight-library-icon.svg`;

export async function onRequest({ params }) {
  const slug = String(params.slug || "");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return new Response("Not found", { status: 404 });
  let response;
  try { response = await fetch(`${API}${encodeURIComponent(slug)}`, { headers: { Accept: "application/json" } }); }
  catch { return new Response("Article service temporarily unavailable. Please try again.", { status: 503, headers: { "Retry-After": "60" } }); }
  if (response.status === 404) return new Response("Article not found", { status: 404 });
  if (!response.ok) return new Response("Article service temporarily unavailable. Please try again.", { status: 503 });
  const item = await response.json();
  const title = esc(item.title || "Insight Library publication");
  const description = esc(item.excerpt || "Read insights and practical guides from Insight Library.");
  const url = `${SITE}/articles/${encodeURIComponent(slug)}/`;
  const image = absolute(item.coverImageUrl);
  const date = item.publishedAt || item.createdAt || new Date().toISOString();
  const type = item.type === "post" ? "Post" : "Article";
  const jsonLd = JSON.stringify({ "@context":"https://schema.org", "@type": item.type === "post" ? "BlogPosting" : "Article", headline: item.title, description: item.excerpt, image: item.coverImageUrl ? [image] : undefined, datePublished: date, dateModified: item.updatedAt || date, author: { "@type":"Organization", name:"Insight Library", url:`${SITE}/about.html` }, publisher: { "@type":"Organization", name:"Insight Library", logo:{"@type":"ImageObject",url:`${SITE}/insight-library-icon.svg`} }, mainEntityOfPage:url }).replace(/</g,"\\u003c");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | Insight Library</title><meta name="description" content="${description}"><link rel="canonical" href="${url}"><link rel="icon" href="/insight-library-icon.svg" type="image/svg+xml"><meta name="theme-color" content="#142b4c"><meta property="og:type" content="article"><meta property="og:site_name" content="Insight Library"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:url" content="${url}"><meta property="og:image" content="${image}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${image}"><script type="application/ld+json">${jsonLd}</script><style>body{margin:0;background:#f5f7fb;color:#182338;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif}.read-header{padding:18px clamp(20px,5vw,72px);background:#101e35}.read-header a{color:#fff;text-decoration:none;font-weight:800}.read-header img{width:190px;max-width:55vw}.article{max-width:850px;margin:42px auto;padding:0 22px 70px}.article-type{color:#087f80;font-size:12px;font-weight:850;letter-spacing:2px;text-transform:uppercase}.article h1{font-size:clamp(32px,6vw,54px);line-height:1.12;letter-spacing:-.04em;margin:12px 0}.excerpt{font-size:clamp(18px,2.5vw,21px);color:#64748b;line-height:1.65}.article-meta{color:#8290a4;font-size:14px;margin:20px 0 26px}.article-cover{width:100%;max-height:480px;object-fit:cover;border-radius:18px;margin:10px 0 24px}.article-body{font-size:18px;line-height:1.85;overflow-wrap:anywhere}.article-body img{max-width:100%;height:auto;border-radius:12px;margin:20px 0}.article-body h2,.article-body h3{line-height:1.3;margin-top:1.8em}.article-body a{color:#2459a6}
.article-body blockquote.resource-recommendation{
  display:block;
  margin:32px 0;
  padding:24px;
  border:1px solid #d8e3f0;
  border-left:5px solid #2459a6;
  border-radius:16px;
  background:linear-gradient(135deg,#ffffff,#f0f5fc);
  color:#263b56;
  box-shadow:0 10px 28px rgba(20,43,76,.09);
}
.article-body blockquote.resource-recommendation p:first-child{
  margin-top:0;
  color:#2459a6;
  font-size:13px;
  font-weight:800;
  letter-spacing:1px;
  text-transform:uppercase;
}
.article-body blockquote.resource-recommendation h3{
  margin:18px 0 10px;
  font-size:23px;
  line-height:1.3;
  color:#142b4c;
}
.article-body blockquote.resource-recommendation img{
  display:block;
  width:100%;
  max-width:240px;
  max-height:300px;
  height:auto;
  object-fit:contain;
  border-radius:12px;
  margin:20px auto;
  box-shadow:0 5px 18px rgba(20,43,76,.12);
}
.article-body blockquote.resource-recommendation a{
  display:inline-block;
  padding:11px 18px;
  border-radius:9px;
  background:#2459a6;
  color:#fff;
  font-weight:750;
  text-decoration:none;
}
.article-body blockquote.resource-recommendation a:hover{
  background:#142b4c;
}
@media(max-width:600px){
  .article-body blockquote.resource-recommendation{padding:18px;margin:24px 0}
  .article-body blockquote.resource-recommendation h3{font-size:20px}
}

.back{display:inline-block;margin-bottom:24px;color:#2459a6;text-decoration:none;font-weight:700}.related-resources{margin-top:44px;padding:24px;border:1px solid #e2e8f0;border-radius:18px;background:white}.related-resources h2{margin-top:0}.site-footer{text-align:center;color:#748198;padding:28px}.site-footer a{color:#2459a6}</style></head><body><header class="read-header"><a href="/"><img src="/insight-library-logo.svg" alt="Insight Library"></a></header><main class="article"><a class="back" href="/#publications">← Back to Insight Library</a><span class="article-type">${type}</span><h1>${title}</h1><p class="excerpt">${description}</p><p class="article-meta">Published ${new Date(date).toLocaleDateString("en",{year:"numeric",month:"long",day:"numeric"})} · Insight Library</p>${item.coverImageUrl ? `<img class="article-cover" src="${esc(image)}" alt="${title}" fetchpriority="high">` : ""}<div class="article-body">${item.bodyHtml || ""}</div><section class="related-resources"><h2>Explore more from Insight Library</h2><p>Discover practical digital resources, guides and learning materials in our library.</p><a href="/">Explore digital resources →</a></section></main><footer class="site-footer">© ${new Date().getFullYear()} Insight Library · <a href="/privacy.html">Privacy</a> · <a href="/terms.html">Terms</a></footer></body></html>`;
  return new Response(html, { headers: { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"public, max-age=300, s-maxage=900", "X-Content-Type-Options":"nosniff", "Referrer-Policy":"strict-origin-when-cross-origin" } });
}
