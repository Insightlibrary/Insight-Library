// Loads the three newest public articles and posts on the homepage.
const EDITORIAL_API = "https://insight-library.onrender.com/api/editorial";

const safeText = value =>
  String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);

function articleURL(slug) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(slug || ""))) {
    return null;
  }

  return `articles/${encodeURIComponent(slug)}/`;
}

function publicationDate(value) {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}

(async () => {
  const target = document.getElementById("publication-list");
  if (!target) return;

  try {
    const response = await fetch(EDITORIAL_API);

    if (!response.ok) {
      throw new Error("Could not load publications");
    }

    const items = await response.json();

    if (!Array.isArray(items)) {
      throw new Error("Unexpected publications response");
    }

    if (!items.length) {
      target.innerHTML =
        '<p class="loading-message">New articles and posts will appear here soon.</p>';
      return;
    }

    const latest = items.slice(0, 3);

    const cards = latest.map(item => {
      const url = articleURL(item.slug);
      if (!url) return "";

      const title = safeText(item.title || "Untitled publication");
      const excerpt = safeText(item.excerpt || "Read this publication on Insight Library.");
      const type = safeText(item.type || "Article");
      const date = safeText(publicationDate(item.publishedAt || item.createdAt));

      const image = typeof item.coverImageUrl === "string" &&
        item.coverImageUrl.startsWith("/api/editorial/image/")
        ? `<img src="https://insight-library.onrender.com${safeText(item.coverImageUrl)}" alt="${title}" loading="lazy">`
        : "<span>INSIGHT<br>LIBRARY</span>";

      return `
        <article class="publication-card">
          <a class="publication-image" href="${url}">
            ${image}
          </a>

          <div class="publication-card-body">
            <span class="publication-kind">${type}</span>
            <h3><a href="${url}">${title}</a></h3>
            <p>${excerpt}</p>
            <a class="publication-read" href="${url}">Read more →</a>
            <small>${date}</small>
          </div>
        </article>
      `;
    }).filter(Boolean);

    target.innerHTML = cards.length
      ? cards.join("") + `
        <div class="publication-archive-link">
          <a href="articles.html">View All Articles & Posts →</a>
        </div>
      `
      : '<p class="loading-message">No readable publications are available yet.</p>';

  } catch (error) {
    console.error("Publications unavailable:", error);

    target.innerHTML =
      '<p class="loading-message">Articles are temporarily unavailable. Please try again later.</p>';
  }
})();
