let menubtn = document.getElementById("menu-btn");

let sidebar = document.getElementById("sidebar");

function toggle(x) {
  sidebar.classList.toggle("active");
  x.classList.toggle("change");

}
// ================================
// SEARCH CONTENT
// ================================

const searchInput = document.getElementById("searchInput");
const resultsDiv = document.getElementById("results");

let allContents = [];


// Load contents for search
async function loadSearchContents() {

  try {

    const response = await fetch(
      "https://insight-library.onrender.com/api/contents"
    );

    if (!response.ok) {
      throw new Error("Failed to load contents");
    }

    allContents = await response.json();

  } catch (error) {

    console.error("Search content error:", error);

  }

}


loadSearchContents();


// Search when user types
if (searchInput && resultsDiv) searchInput.addEventListener("input", () => {

  const query = searchInput.value
    .trim()
    .toLowerCase();


  // Clear results when search is empty
  if (query.length === 0) {

    resultsDiv.innerHTML = "";

    return;

  }


  // Find matching contents
  const matchingContents = allContents.filter(content => {

    const title = content.title
      ? content.title.toLowerCase()
      : "";

    const description = content.description
      ? content.description.toLowerCase()
      : "";


    return (
      title.includes(query) ||
      description.includes(query)
    );

  });


  // No results
  if (matchingContents.length === 0) {

    resultsDiv.innerHTML = `
      <div class="result-item">
        <p>No content found.</p>
      </div>
    `;

    return;

  }


  // Display search results
  resultsDiv.innerHTML = matchingContents.map(content => {

    return `
      <div class="result-item">

        <a href="content.html?id=${encodeURIComponent(content._id)}">
          ${escapeHTML(content.title || "Untitled resource")}
        </a>

      </div>
    `;

  }).join("");

});

// ==================================================
// LOAD AND DISPLAY THE PUBLISHED LIBRARY
// ==================================================

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function currencySymbol(currency) {
  return ({ NGN: "₦", USD: "$", GBP: "£", EUR: "€", CAD: "CA$", AUD: "A$", ZAR: "R" })[currency] || "₦";
}

async function loadContents() {
  const contentList = document.getElementById("content-list");
  if (!contentList) return;
  try {
    contentList.innerHTML = '<p class="loading-message">Loading the library…</p>';
    const token = localStorage.getItem("token");
    const response = await fetch("https://insight-library.onrender.com/api/contents");
    if (!response.ok) throw new Error("The library could not be loaded.");
    const contents = await response.json();
    let purchasedIds = [];
    if (token) {
      try {
        const purchaseResponse = await fetch("https://insight-library.onrender.com/api/payments/my-purchases", { headers: { Authorization: `Bearer ${token}` } });
        if (purchaseResponse.ok) {
          const purchases = await purchaseResponse.json();
          purchasedIds = purchases.map(item => String(item.contentId));
        }
      } catch (error) { console.warn("Purchase list unavailable:", error); }
    }
    if (!Array.isArray(contents) || contents.length === 0) {
      contentList.innerHTML = '<div class="empty-library"><h3>Your library is getting ready</h3><p>New digital resources will appear here when they are published.</p></div>';
      return;
    }
    const buyerCurrency = localStorage.getItem("buyerCurrency") || "NGN";
    const cards = await Promise.all(contents.map(async (content) => {
      const id = escapeHTML(content._id);
      const title = escapeHTML(content.title || "Untitled resource");
      const description = escapeHTML(content.description || "No description has been provided.");
      const isFree = content.contentType === "free";
      const purchased = purchasedIds.includes(String(content._id));
      let priceLabel = "Free";
      if (!isFree) {
        let amount = Number(content.price) || 0;
        let currency = content.priceCurrency || "NGN";
        if (buyerCurrency !== currency) {
          try {
            const conversionResponse = await fetch(`https://insight-library.onrender.com/api/currency/convert/${encodeURIComponent(content._id)}?currency=${encodeURIComponent(buyerCurrency)}`);
            if (conversionResponse.ok) { const converted = await conversionResponse.json(); amount = Number(converted.convertedPrice); currency = converted.buyerCurrency || buyerCurrency; }
          } catch (error) { console.warn("Price conversion unavailable:", error); }
        }
        priceLabel = `${currencySymbol(currency)}${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
      const fileFormat = (content.fileName || "").split(".").pop().toUpperCase();
      const fileSize = Number(content.fileSizeBytes) > 0
        ? `${(Number(content.fileSizeBytes) / (1024 * 1024)).toFixed(1)} MB`
        : "Digital file";
      const actionLabel = isFree ? "Download free" : purchased ? "Download resource" : "Get this resource";
      const actionType = isFree ? "free" : purchased ? "download" : "buy";
      const cover = content.coverImageUrl
        ? `<img class="resource-cover" src="https://insight-library.onrender.com${escapeHTML(content.coverImageUrl)}" alt="Cover for ${title}" loading="lazy">`
        : `<div class="resource-cover resource-cover-placeholder" aria-label="No cover image available"><span>INSIGHT<br>LIBRARY</span></div>`;
      const preview = content.previewEnabled && content.previewFileUrl
        ? `<a class="resource-preview" href="https://insight-library.onrender.com${escapeHTML(content.previewFileUrl)}" target="_blank" rel="noopener noreferrer">View sample preview ↗</a>`
        : `<span class="resource-no-preview">Preview not available</span>`;
      return `<article class="content-card resource-card">
        <a class="resource-cover-link" href="content.html?id=${encodeURIComponent(content._id)}" aria-label="View ${title}">${cover}</a>
        <div class="resource-card-body">
          <div class="resource-card-top"><span class="resource-type">${isFree ? "FREE RESOURCE" : "DIGITAL RESOURCE"}</span><span class="resource-price">${escapeHTML(priceLabel)}</span></div>
          <h3><a href="content.html?id=${encodeURIComponent(content._id)}">${title}</a></h3>
          <p class="resource-description">${description}</p>
          <div class="resource-meta"><span>${escapeHTML(fileFormat || "FILE")} · ${escapeHTML(fileSize)}</span>${content.previewPages ? `<span>${Number(content.previewPages)} preview pages</span>` : ""}${preview}</div>
          <button class="resource-action" type="button" data-action="${actionType}" data-content-id="${id}">${actionLabel}</button>
        </div>
      </article>`;
    }));
    contentList.innerHTML = cards.join("");
    contentList.querySelectorAll("[data-action]").forEach(button => {
      button.addEventListener("click", () => {
        const id = button.dataset.contentId;
        if (button.dataset.action === "free") downloadFreeContent(id);
        else if (button.dataset.action === "download") downloadContent(id);
        else buyContent(id);
      });
    });
  } catch (error) {
    console.error("Library loading error:", error);
    contentList.innerHTML = '<div class="empty-library"><h3>We could not load the library</h3><p>Please refresh the page or try again shortly.</p></div>';
  }
}

loadContents();

// BUY CONTENT

async function buyContent(contentId) {
  try {
    const token = localStorage.getItem("token");

const buyerCurrency =
  localStorage.getItem("buyerCurrency") || "NGN";
  
  console.log(
  "BUYER CURRENCY:",
  buyerCurrency
);
  
    if (!token) {
  localStorage.setItem("pendingContentId", contentId);
  window.location.href = "login.html";
  return;
}
localStorage.setItem("pendingContentId", contentId);

    const response = await fetch(
      "https://insight-library.onrender.com/api/payments/initialize",
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },

        body: JSON.stringify({
  contentId: contentId,
  buyerCurrency: buyerCurrency
})
      }
    );

    const data = await response.json();

    if (!response.ok) {

  if (
    buyerCurrency === "USD" 
  ) {
    alert(
      "USD checkout is not currently available. Please switch your currency to NGN and try again."
    );
  } else {
    alert(
      data.message ||
      "Payment could not be initialized."
    );
  }

  return;
}

    // Send customer to Paystack Checkout
    window.location.href =
      data.payment.data.authorization_url;

  } catch (error) {
    console.error("Payment error:", error);

    alert("Something went wrong while starting payment.");
  }
}
// DOWNLOAD PURCHASED CONTENT
async function downloadContent(contentId) {
  try {
    const token = localStorage.getItem("token");

    if (!token) {
      alert("Please log in again.");
      window.location.href = "login.html";
      return;
    }

    const response = await fetch(
      `https://insight-library.onrender.com/api/payments/download/${contentId}`,
      {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${token}`
        }
      }
    );

    if (!response.ok) {
      const data = await response.json();

      throw new Error(
        data.message || "Download failed."
      );
    }

    // Receive the PDF from the backend
    const blob = await response.blob();

    // Create a temporary URL for the PDF
    const downloadUrl = URL.createObjectURL(blob);

    // Create a temporary download link
    const link = document.createElement("a");

    link.href = downloadUrl;
    link.download = "Insight-Library-content.pdf";

    document.body.appendChild(link);

    link.click();

    link.remove();

    // Remove the temporary URL
    URL.revokeObjectURL(downloadUrl);

  } catch (error) {

    console.error("Download error:", error);

    alert(
      error.message || "Download failed."
    );
  }
}

// DOWNLOAD FREE CONTENT
async function downloadFreeContent(contentId) {
  try {
    const response = await fetch(
      `https://insight-library.onrender.com/api/payments/download-free/${contentId}`
    );

    if (!response.ok) {
  const errorText = await response.text();

  throw new Error(
    errorText || "Free download failed."
  );
}

    // Get the file from the response
    const blob = await response.blob();

    // Create a temporary download link
    const downloadUrl =
      URL.createObjectURL(blob);

    const link =
      document.createElement("a");

    link.href = downloadUrl;

    // Try to get the filename from the server
    const contentDisposition =
      response.headers.get(
        "Content-Disposition"
      );

    let fileName =
      "Insight-Library-content";

    if (contentDisposition) {
      const match =
        contentDisposition.match(
          /filename="([^"]+)"/
        );

      if (match && match[1]) {
        fileName = match[1];
      }
    }

    link.download = fileName;

    document.body.appendChild(link);

    link.click();

    link.remove();

    URL.revokeObjectURL(downloadUrl);

  } catch (error) {

    console.error(
      "Free download error:",
      error
    );

    alert(
      error.message ||
      "Free download failed."
    );
  }
}
// ================================
// ACCOUNT / LOGGED-IN USERs
// ================================

const accountButton =
  document.getElementById("account-btn");

const accountGreeting =
  document.getElementById("account-greeting");

async function loadLoggedInUser() {

  const token =
    localStorage.getItem("token");

  // User is not logged in
  if (!token) {

    accountGreeting.textContent =
      "Hi";

    return;
  }

  try {

    const response = await fetch(
      "https://insight-library.onrender.com/api/v1/auth/me",
      {
        headers: {
          "Authorization":
            `Bearer ${token}`
        }
      }
    );

    if (!response.ok) {

      accountGreeting.textContent =
        "Hi";

      return;
    }

    const user =
      await response.json();

    const firstName =
  user.name.trim().split(" ")[0];

accountGreeting.textContent =
  `Hi, ${firstName}`;

accountMenuName.textContent =
  user.name;

  } catch (error) {

    console.error(
      "Account loading error:",
      error
    );

    accountGreeting.textContent =
      "Hi";
  }

}

loadLoggedInUser();

// ================================
// ACCOUNT MENU
// ================================

const accountMenu =
  document.getElementById("account-menu");

const accountMenuName =
  document.getElementById("account-menu-name");

const logoutButton =
  document.getElementById("logout-btn");


// OPEN / CLOSE ACCOUNT MENU

accountButton.addEventListener("click", () => {

  accountMenu.classList.toggle("active");

});


// CLOSE MENU WHEN CLICKING OUTSIDE

document.addEventListener("click", (event) => {

  if (
    !accountButton.contains(event.target) &&
    !accountMenu.contains(event.target)
  ) {

    accountMenu.classList.remove("active");

  }

});

// ================================
// SIGN OUT
// ================================

logoutButton.addEventListener("click", () => {

  // Remove the login token
  localStorage.removeItem("token");

  // Remove any pending purchase
  localStorage.removeItem("pendingContentId");

  // Close the account menu
  accountMenu.classList.remove("active");

  // Return to the homepage
  window.location.href = "index.html";

});

// ================================
// BUYER CURRENCY SELECTION
// ================================

const currencySelect =
  document.getElementById("currency-select");

if (currencySelect) {

  const savedCurrency =
    localStorage.getItem("buyerCurrency");

  if (savedCurrency) {
    currencySelect.value = savedCurrency;
  }

  currencySelect.addEventListener(
    "change",
    function () {

      localStorage.setItem(
        "buyerCurrency",
        currencySelect.value
      );

    }
  );

}





