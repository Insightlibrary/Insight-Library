// Loads public articles and posts. This endpoint intentionally works for signed-out visitors.
const EDITORIAL_API = "https://insight-library.onrender.com/api/editorial";
const safeText = value => String(value || "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
(async () => {
  const target = document.getElementById("publication-list"); if (!target) return;
  try {
    const response = await fetch(EDITORIAL_API); if (!response.ok) throw new Error("Could not load publications");
    const items = await response.json();
    if (!items.length) { target.innerHTML = '<p class="loading-message">New articles and posts will appear here soon.</p>'; return; }
    target.innerHTML = items.map(item => `<article class="publication-card"><a class="publication-image" href="publication.html?slug=${encodeURIComponent(item.slug)}">${item.coverImageUrl ? `<img src="https://insight-library.onrender.com${safeText(item.coverImageUrl)}" alt="" loading="lazy">` : '<span>INSIGHT<br>LIBRARY</span>'}</a><div class="publication-card-body"><span class="publication-kind">${safeText(item.type)}</span><h3><a href="publication.html?slug=${encodeURIComponent(item.slug)}">${safeText(item.title)}</a></h3><p>${safeText(item.excerpt)}</p><a class="publication-read" href="publication.html?slug=${encodeURIComponent(item.slug)}">Read more →</a><small>${new Date(item.publishedAt || item.createdAt).toLocaleDateString()}</small></div></article>`).join("");
  } catch (error) { console.error("Publications unavailable:", error); target.innerHTML = '<p class="loading-message">Articles are temporarily unavailable. Please try again later.</p>'; }
})();
