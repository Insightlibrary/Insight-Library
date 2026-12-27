const API = "https://insight-library.onrender.com/api/contents/";
const API_ORIGIN = "https://insight-library.onrender.com";
const SITE = "https://insight-library.pages.dev";

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

function absoluteApiUrl(value) {
  if (!value) return "";

  try {
    const url = new URL(value, API_ORIGIN);

    if (!["https:", "http:"].includes(url.protocol)) return "";
    if (url.origin !== API_ORIGIN) return "";

    return url.href;
  } catch {
    return "";
  }
}

function formatPrice(price, currency) {
  const amount = Number(price);

  if (!Number.isFinite(amount) || amount < 0) return "Price unavailable";
  if (currency === "NGN" && amount === 0) return "Free";

  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency
    }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

export async function onRequest(context) {
  const { request } = context;

  if (request.method !== "GET" && request.method !== "HEAD") {
    return context.next();
  }

  const requestUrl = new URL(request.url);
  const id = requestUrl.searchParams.get("id");

  // Preserve the original static page when no resource ID is supplied.
  if (!id) return context.next();

  // MongoDB ObjectId format.
  if (!/^[a-f0-9]{24}$/i.test(id)) {
    return new Response("Resource not found", { status: 404 });
  }

  let response;

  try {
    response = await fetch(`${API}${encodeURIComponent(id)}`, {
      headers: { Accept: "application/json" }
    });
  } catch {
    return new Response(
      "Resource service temporarily unavailable. Please try again.",
      {
        status: 503,
        headers: { "Retry-After": "60" }
      }
    );
  }

  if (response.status === 404) {
    return new Response("Resource not found", { status: 404 });
  }

  if (!response.ok) {
    return new Response(
      "Resource service temporarily unavailable. Please try again.",
      { status: 503 }
    );
  }

  let item;

  try {
    item = await response.json();
  } catch {
    return new Response("Invalid resource response", { status: 502 });
  }

  if (!item || String(item._id) !== id) {
    return new Response("Resource not found", { status: 404 });
  }

  const title = esc(item.title || "Digital Resource");
  const description = esc(
    item.description || "Explore this digital resource from Insight Library."
  );

  const currency = /^[A-Z]{3}$/.test(item.priceCurrency || "")
    ? item.priceCurrency
    : "NGN";

  const price = Number(item.price);
  const priceText = item.contentType === "free"
    ? "Free"
    : esc(formatPrice(price, currency));

  const url = `${SITE}/content.html?id=${encodeURIComponent(id)}`;
  const image = absoluteApiUrl(item.coverImageUrl);
  const preview = item.previewEnabled
    ? absoluteApiUrl(item.previewFileUrl)
    : "";

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name: item.title || "Digital Resource",
    description: item.description || "",
    image: image || undefined,
    category: "Digital resource",
    brand: {
      "@type": "Brand",
      name: "Insight Library"
    },
    offers: {
      "@type": "Offer",
      url,
      price: Number.isFinite(price) && price >= 0 ? price : 0,
      priceCurrency: currency
    }
  }).replace(/</g, "\\u003c");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">

  <title>${title} | Insight Library</title>
  <meta name="description" content="${description}">
  <meta name="robots" content="index, follow">

  <link rel="canonical" href="${url}">
  <link rel="icon" href="/insight-library-icon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/index.css">

  <meta name="theme-color" content="#142b4c">

  <meta property="og:type" content="product">
  <meta property="og:site_name" content="Insight Library">
  <meta property="og:title" content="${title} | Insight Library">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${url}">
  ${image ? `<meta property="og:image" content="${esc(image)}">` : ""}

  <meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">
  <meta name="twitter:title" content="${title} | Insight Library">
  <meta name="twitter:description" content="${description}">
  ${image ? `<meta name="twitter:image" content="${esc(image)}">` : ""}

  <script type="application/ld+json">${jsonLd}</script>

  <style>
    .detail-cover {
      display:block;
      width:min(100%,420px);
      max-height:480px;
      object-fit:contain;
      border-radius:18px;
      margin:0 auto 26px;
      box-shadow:0 12px 32px rgba(20,40,75,.12)
    }
    .content-detail-actions {
      display:flex;
      flex-wrap:wrap;
      gap:12px;
      align-items:center;
      margin-top:22px
    }
    .preview-link {
      display:inline-flex;
      padding:12px 16px;
      border:1px solid #174ea6;
      border-radius:10px;
      font-weight:700
    }
    .resource-seo-description {
      line-height:1.8;
      overflow-wrap:anywhere
    }
  </style>
</head>

<body>
  <header class="header">
    <div class="headercontainer">
      <a href="/" class="logo">
        <img src="/insight-library-icon.svg" alt="Insight Library logo">
      </a>

      <div class="l-text">
        <span class="span1">Insight</span>
        <span class="span2">Library</span>
      </div>

      <a href="/#searchInput" class="search-icon">
        <img src="/search-icon.png" alt="Search">
      </a>

      <a href="/" class="content-back">Home</a>
    </div>
  </header>

  <main class="single-content">
    <div id="content-page" class="content-page">
      ${image ? `<img class="detail-cover" src="${esc(image)}" alt="${title}" fetchpriority="high">` : ""}

      <h1>${title}</h1>

      <div class="resource-seo-description">
        <p>${description}</p>
      </div>

      <p><strong>Price:</strong> ${priceText}</p>
      <p><strong>Resource type:</strong> ${item.contentType === "free" ? "Free resource" : "Paid resource"}</p>

      ${preview ? `
        <div class="content-detail-actions">
          <a class="preview-link" href="${esc(preview)}" target="_blank" rel="noopener noreferrer">
            View Resource Preview
          </a>
        </div>
      ` : ""}

      <p>Explore this digital resource from Insight Library.</p>
    </div>
  </main>

  <footer class="footer">
    <div class="footer-container">
      <div class="footer-section">
        <h3>Insight Library</h3>
        <p>A curated library of useful digital resources and downloads learning and growth.</p>
      </div>

      <div class="footer-section">
        <h3>Quick Links</h3>
        <a href="/">Home</a>
        <a href="/about.html">About Us</a>
        <a href="/contact.html">Contact</a>
      </div>

      <div class="footer-section">
        <h3>Legal</h3>
        <a href="/privacy.html">Privacy Policy</a>
        <a href="/terms.html">Terms &amp; Conditions</a>
        <a href="/Disclaimer.html">Disclaimer</a>
      </div>

      <div class="footer-section">
        <h3>Contact</h3>
        <p>Email: insightlibrary451@gmail.com</p>
        <p>Location: Nigeria</p>
      </div>
    </div>

    <div class="footer-bottom">
      <p>© 2026 Insight Library. All rights reserved.</p>
    </div>
  </footer>

  <script src="/content.js"></script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=300",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin"
    }
  });
}
