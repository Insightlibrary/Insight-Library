// A public, shareable reader page. It does not check login status.
const API = "https://insight-library.onrender.com/api/editorial/read/";
const slug = new URLSearchParams(location.search).get("slug") || location.pathname.split("/").filter(Boolean).pop();
const root = document.getElementById("article");
const escape = value => String(value || "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
(async () => {
  try {
    if (!slug || slug === "publication.html") throw new Error("This publication link is incomplete.");
    const response = await fetch(API + encodeURIComponent(slug)); const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Publication not found");
    document.title = `${data.title} | Insight Library`;
    document.querySelector('meta[name="description"]').content = data.excerpt;
    root.innerHTML = `<a class="back" href="index.html#publications">← Back to Insight Library</a><span class="article-type">${escape(data.type.toUpperCase())}</span><h1>${escape(data.title)}</h1><p class="excerpt">${escape(data.excerpt)}</p><p class="article-meta">Published ${new Date(data.publishedAt || data.createdAt).toLocaleDateString()}</p>${data.coverImageUrl ? `<img class="article-cover" src="https://insight-library.onrender.com${escape(data.coverImageUrl)}" alt="Cover image">` : ""}<div class="article-body">${data.bodyHtml}</div>`;
  } catch (error) { root.innerHTML = `<a class="back" href="index.html">← Home</a><div class="error"><h1>Publication unavailable</h1><p>${escape(error.message)}</p></div>`; }
})();
