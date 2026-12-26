const API = "https://insight-library.onrender.com/api";
const SITE = "https://insight-library.pages.dev";
export async function onRequest() {
  let articles = [], resources = [];
  try {
    const [articleResponse, resourceResponse] = await Promise.all([fetch(`${API}/editorial`), fetch(`${API}/contents`)]);
    if (articleResponse.ok) articles = await articleResponse.json();
    if (resourceResponse.ok) resources = await resourceResponse.json();
  } catch {}
  const urls = [
    `<url><loc>${SITE}/</loc></url>`,
    ...articles.filter(item => item.slug).map(item => `<url><loc>${SITE}/articles/${encodeURIComponent(item.slug)}/</loc><lastmod>${new Date(item.updatedAt || item.publishedAt || item.createdAt || Date.now()).toISOString()}</lastmod></url>`),
    ...resources.filter(item => item._id).map(item => `<url><loc>${SITE}/content.html?id=${encodeURIComponent(item._id)}</loc><lastmod>${new Date(item.updatedAt || item.createdAt || Date.now()).toISOString()}</lastmod></url>`),
    ...["articles.html","about.html","contact.html","privacy.html","terms.html","Disclaimer.html"].map(path => `<url><loc>${SITE}/${path}</loc></url>`)
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`, { headers: { "Content-Type":"application/xml; charset=utf-8", "Cache-Control":"public, max-age=300" } });
}
