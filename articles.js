// Loads all publicly published articles and posts.
const EDITORIAL_API = "https://insight-library.onrender.com/api/editorial";
const IMAGE_HOST = "https://insight-library.onrender.com";

const escapeHTML = value =>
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

  return `/articles/${encodeURIComponent(slug)}/`;
}

function imageURL(path) {
  if (typeof path !== "string") return "";

  if (path.startsWith("/api/editorial/image/")) {
    return IMAGE_HOST + path;
  }

  if (path.startsWith("https://")) {
    return path;
  }

  return "";
}

function formatDate(value) {
  if (!value) return "Publication date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Publication date unavailable";
  }

  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric"
  });
}

async function loadArticles() {
  const status = document.getElementById("archive-status");
  const target = document.getElementById("archive-list");

  try {
    const response = await fetch(EDITORIAL_API);

    if (!response.ok) {
      throw new Error("Could not load published articles.");
    }

    const items = await response.json();

    if (!Array.isArray(items)) {
      throw new Error("Unexpected response from the publications service.");
    }

    if (items.length === 0) {
      status.textContent = "Published articles: 0";
      target.innerHTML =
        '<p class="archive-message">No articles or posts have been published yet. Please check back soon.</p>';
      return;
    }

    const cards = items.map(item => {
      const url = articleURL(item.slug);

      // Do not create a link if an article has an invalid slug.
      if (!url) return "";

      const title = escapeHTML(item.title || "Untitled publication");
      const excerpt = escapeHTML(item.excerpt || "Read this publication on Insight Library.");
      const type = escapeHTML(item.type || "Article");
      const date = escapeHTML(formatDate(item.publishedAt || item.createdAt));
      const cover = imageURL(item.coverImageUrl);

      const image = cover
        ? `<img src="${escapeHTML(cover)}" alt="${title}" loading="lazy">`
        : "<span>INSIGHT<br>LIBRARY</span>";

      return `
        <article class="archive-card">
          <a class="archive-cover" href="${url}">
            ${image}
          </a>

          <div class="archive-card-body">
            <span class="archive-kind">${type}</span>

            <h2>
              <a href="${url}">${title}</a>
            </h2>

            <p class="archive-excerpt">${excerpt}</p>

            <div class="archive-meta">
              <span class="archive-date">${date}</span>
              <a class="archive-read" href="${url}">Read article →</a>
            </div>
          </div>
        </article>
      `;
    }).filter(Boolean);

    if (cards.length === 0) {
      status.textContent = "No readable publications are available.";
      return;
    }

    status.textContent = `Showing ${cards.length} published article${cards.length === 1 ? "" : "s"} and post${cards.length === 1 ? "" : "s"}.`;
    target.innerHTML = cards.join("");

  } catch (error) {
    console.error("Article archive error:", error);
    status.textContent = "Articles are temporarily unavailable.";
    target.innerHTML =
      '<p class="archive-message">We could not load the articles right now. Please try again later.</p>';
  }
}

loadArticles();
