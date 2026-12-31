let menubtn = document.getElementById("menu-btn");

let sidebar = document.getElementById("sidebar");

function toggle(x) {
  sidebar.classList.toggle("active");
  x.classList.toggle("change");

}
// ================================
// SEARCH ACROSS RESOURCES + ARTICLES + POSTS
// ================================
const searchInput = document.getElementById("searchInput");
const resultsDiv = document.getElementById("results");
let allContents = [];
let allPublications = [];
let searchReady = false;

async function loadSearchData() {
  if (!searchInput || !resultsDiv) return;
  try {
    const [resourceResponse, publicationResponse] = await Promise.all([
      fetch("https://insight-library.onrender.com/api/contents"),
      fetch("https://insight-library.onrender.com/api/editorial")
    ]);
    if (!resourceResponse.ok || !publicationResponse.ok) throw new Error("Search data could not be loaded");
    const [resources, publications] = await Promise.all([resourceResponse.json(), publicationResponse.json()]);
    allContents = Array.isArray(resources) ? resources : [];
    allPublications = Array.isArray(publications) ? publications : [];
    searchReady = true;
    if (searchInput.value.trim()) renderSearchResults(searchInput.value);
  } catch (error) {
    console.error("Search data error:", error);
    resultsDiv.innerHTML = '<p class="search-status">Search is temporarily unavailable. Please try again shortly.</p>';
  }
}

function renderSearchResults(rawQuery) {
  const query = String(rawQuery || "").trim().toLocaleLowerCase();
  if (!query) { resultsDiv.innerHTML = ""; return; }
  if (!searchReady) { resultsDiv.innerHTML = '<p class="search-status">Loading search results…</p>'; return; }

  const resourceResults = allContents.filter(item => `${item.title || ""} ${item.description || ""}`.toLocaleLowerCase().includes(query)).map(item => ({
    kind: "Digital resource", title: item.title || "Untitled resource", description: item.description || "",
    href: `content.html?id=${encodeURIComponent(item._id)}`, price: item.contentType === "free" ? "Free" : `${item.priceCurrency || "NGN"} ${Number(item.price || 0).toLocaleString()}`
  }));
  const publicationResults = allPublications.filter(item => `${item.title || ""} ${item.excerpt || ""}`.toLocaleLowerCase().includes(query)).map(item => ({
    kind: item.type === "post" ? "Post" : "Article", title: item.title || "Untitled publication", description: item.excerpt || "",
    href: `articles/${encodeURIComponent(item.slug)}/`, price: ""
  }));
  const matches = [...publicationResults, ...resourceResults];
  if (!matches.length) {
    resultsDiv.innerHTML = `<div class="search-empty"><strong>No matching results</strong><p>Try another title, topic or keyword.</p></div>`;
    return;
  }
  resultsDiv.innerHTML = `<p class="search-count">${matches.length} result${matches.length === 1 ? "" : "s"} found</p>` + matches.map(item => `
    <article class="unified-search-result">
      <div class="unified-search-result-top"><span class="search-kind search-kind-${item.kind.toLowerCase().replace(/\s+/g,"-")}">${escapeHTML(item.kind)}</span>${item.price ? `<span class="search-price">${escapeHTML(item.price)}</span>` : ""}</div>
      <h3><a href="${item.href}">${escapeHTML(item.title)}</a></h3>
      <p>${escapeHTML(item.description.slice(0, 190))}${item.description.length > 190 ? "…" : ""}</p>
      <a class="search-open-link" href="${item.href}">${item.kind === "Digital resource" ? "View resource" : "Read full publication"} →</a>
    </article>`).join("");
}

if (searchInput && resultsDiv) {
  searchInput.addEventListener("input", () => renderSearchResults(searchInput.value));
  loadSearchData();
}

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

// RESUME A PURCHASE AFTER LOGIN
function resumePendingPurchaseFromUrl() {
  const url = new URL(window.location.href);
  const contentId = url.searchParams.get("buy");

  if (!contentId) return;

  // Remove the one-time checkout instruction from the address bar.
  url.searchParams.delete("buy");
  window.history.replaceState(
    {},
    document.title,
    `${url.pathname}${url.search}${url.hash}`
  );

  // Reject unexpected or malformed content IDs.
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(contentId)) {
    alert("The selected resource link is invalid. Please select the resource again.");
    return;
  }

  // Preserve the selected resource if login is still required.
  if (!localStorage.getItem("token")) {
    localStorage.setItem("pendingContentId", contentId);
    window.location.href = "login.html";
    return;
  }

  localStorage.setItem("pendingContentId", contentId);
  buyContent(contentId);
}

resumePendingPurchaseFromUrl();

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

// =====================================================
// INSIGHT LIBRARY ACCOUNT MANAGEMENT
// =====================================================

// Get account elements from the HTML.

const accountButton =
  document.getElementById("account-btn");

const accountGreeting =
  document.getElementById("account-greeting");

const accountMenu =
  document.getElementById("account-menu");

const accountMenuName =
  document.getElementById("account-menu-name");

// Header sign-out button.
const headerLogoutButton =
  document.getElementById("header-logout-btn");

// Sidebar sign-out button.
const logoutButton =
  document.getElementById("logout-btn");

// Sidebar profile elements.
const sidebarAccountName =
  document.getElementById("sidebar-account-name");

const sidebarAccountStatus =
  document.getElementById("sidebar-account-status");

const sidebarUserAvatar =
  document.getElementById("sidebar-user-avatar");

const sidebarAccountLinks =
  document.getElementById("sidebar-account-links");

const sidebarGuestActions =
  document.getElementById("sidebar-guest-actions");

const sidebarUserProfile =
  document.getElementById("sidebar-user-profile");


// =====================================================
// DISPLAY GUEST ACCOUNT
// =====================================================

function displayGuestAccount() {

  // Header greeting.
  if (accountGreeting) {
    accountGreeting.textContent = "Hi";
  }

  if (accountMenuName) {
    accountMenuName.textContent = "Welcome";
  }

  // Sidebar profile.
  if (sidebarAccountName) {
    sidebarAccountName.textContent = "Welcome, Guest";
  }

  if (sidebarAccountStatus) {
    sidebarAccountStatus.textContent = "Sign in to your account";
  }

  if (sidebarUserAvatar) {
    sidebarUserAvatar.textContent = "G";
  }

  // Hide account-only links.
  if (sidebarAccountLinks) {
    sidebarAccountLinks.style.display = "none";
  }

  // Hide profile information.
  if (sidebarUserProfile) {
    sidebarUserProfile.style.display = "none";
  }

  // Show login and registration.
  if (sidebarGuestActions) {
    sidebarGuestActions.style.display = "flex";
  }

  // Hide sign-out buttons.
  if (logoutButton) {
    logoutButton.style.display = "none";
  }

  if (headerLogoutButton) {
    headerLogoutButton.style.display = "none";
  }
}


// =====================================================
// DISPLAY LOGGED-IN ACCOUNT
// =====================================================

function displayLoggedInAccount(user) {

  const fullName =
    typeof user.name === "string" && user.name.trim()
      ? user.name.trim()
      : "Library Member";

  // Extract first name.
  const firstName =
    fullName.split(/\s+/)[0];

  // Update header greeting.
  if (accountGreeting) {
    accountGreeting.textContent = `Hi, ${firstName}`;
  }

  if (accountMenuName) {
    accountMenuName.textContent = fullName;
  }

  // Update sidebar profile.
  if (sidebarAccountName) {
    sidebarAccountName.textContent = fullName;
  }

  if (sidebarAccountStatus) {
    sidebarAccountStatus.textContent = "Insight Library Member";
  }

  // Create avatar from the user's first initial.
  if (sidebarUserAvatar) {
    sidebarUserAvatar.textContent =
      firstName.charAt(0).toUpperCase();
  }

  // Show profile and account links.
  if (sidebarUserProfile) {
    sidebarUserProfile.style.display = "flex";
  }

  if (sidebarAccountLinks) {
    sidebarAccountLinks.style.display = "flex";
  }

  // Hide guest buttons.
  if (sidebarGuestActions) {
    sidebarGuestActions.style.display = "none";
  }

  // Show sign-out buttons.
  if (logoutButton) {
    logoutButton.style.display = "flex";
  }

  if (headerLogoutButton) {
    headerLogoutButton.style.display = "block";
  }
}


// =====================================================
// LOAD LOGGED-IN USER FROM BACKEND
// =====================================================

async function loadLoggedInUser() {

  const token =
    localStorage.getItem("token");

  // No token means visitor is not logged in.
  if (!token) {

    displayGuestAccount();

    return;
  }

  try {

    const response = await fetch(
      "https://insight-library.onrender.com/api/v1/auth/me",
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    // Invalid or expired token.
    if (!response.ok) {

      displayGuestAccount();

      return;
    }

    const user = await response.json();

    // Display authenticated user.
    displayLoggedInAccount(user);

  } catch (error) {

    console.error(
      "Account loading error:",
      error
    );

    // Avoid treating a network error as a logout.
    if (localStorage.getItem("token")) {

      if (sidebarAccountName) {
        sidebarAccountName.textContent = "Account";
      }

      if (sidebarAccountStatus) {
        sidebarAccountStatus.textContent =
          "Account information unavailable";
      }
    }
  }
}


// Load account information when page opens.
loadLoggedInUser();


// =====================================================
// OPEN AND CLOSE HEADER ACCOUNT MENU
// =====================================================

if (accountButton && accountMenu) {

  accountButton.addEventListener("click", () => {

    accountMenu.classList.toggle("active");

  });

  // Close dropdown when clicking outside.
  document.addEventListener("click", (event) => {

    if (
      !accountButton.contains(event.target) &&
      !accountMenu.contains(event.target)
    ) {

      accountMenu.classList.remove("active");

    }

  });

}


// =====================================================
// PROFESSIONAL SIGN-OUT CONFIRMATION
// =====================================================

function confirmSignOut() {

  // Ask user before removing authentication.
  const confirmed = window.confirm(
    "Are you sure you want to sign out of your Insight Library account?"
  );

  // User selected Cancel.
  if (!confirmed) {

    return;

  }

  // User confirmed sign-out.
  localStorage.removeItem("token");

  // Clear pending purchase information.
  localStorage.removeItem("pendingContentId");

  // Close account dropdown.
  if (accountMenu) {

    accountMenu.classList.remove("active");

  }

  // Return to homepage.
  window.location.href = "index.html";

}


// Attach sign-out event to sidebar button.
if (logoutButton) {

  logoutButton.addEventListener(
    "click",
    confirmSignOut
  );

}


// Attach sign-out event to header dropdown button.
if (headerLogoutButton) {

  headerLogoutButton.addEventListener(
    "click",
    confirmSignOut
  );

}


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





