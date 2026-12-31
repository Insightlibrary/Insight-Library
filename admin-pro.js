// Admin publishing tools. All privileged requests carry the existing JWT.
const API_ROOT = "https://insight-library.onrender.com/api";
const token = () => localStorage.getItem("token");
const authHeaders = () => ({ Authorization: `Bearer ${token()}` });
const $ = (id) => document.getElementById(id);
async function api(path, options = {}) {
  const response = await fetch(`${API_ROOT}${path}`, { ...options, headers: { ...authHeaders(), ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status})`);
  return data;
}
function say(target, message, error = false) { target.textContent = message; target.style.color = error ? "#b42318" : "#187442"; }
function escapeText(value = "") { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]); }

// Require admin authorization early; the API remains the real security boundary.
if (!token()) { location.href = "login.html?next=admin.html"; }

let publications = [];
let editingCoverUrl = "";
let recommendationResources = [];
async function loadRecommendationResources() {
  const select = $("resourceRecommendation"); if (!select) return;
  try { recommendationResources = await api("/contents"); select.innerHTML = '<option value="">Choose a resource to recommend…</option>' + recommendationResources.map(item => `<option value="${escapeText(item._id)}">${escapeText(item.title)} (${item.contentType === "free" ? "Free" : "Paid"})</option>`).join(""); }
  catch (error) { select.innerHTML = '<option value="">Resources could not be loaded</option>'; }
}
async function loadPublications() {
  const list = $("publicationList");
  $("statPublications").textContent = "0";

  try {
    publications = await api("/editorial/admin");

    if (!publications.length) {
      list.textContent = "No articles or posts yet. Create your first publication above.";
    } else {
      list.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Title</th><th>Type</th><th>Status</th><th>Updated</th><th>Actions</th></tr></thead><tbody>${publications.map(p => `<tr><td>${escapeText(p.title)}</td><td>${escapeText(p.type)}</td><td><span class="pill ${p.status === "published" ? "success" : ""}">${escapeText(p.status)}</span></td><td>${new Date(p.updatedAt).toLocaleDateString()}</td><td><div class="row-actions"><button class="secondary" data-edit="${p.id}">Edit</button><button class="danger" data-delete="${p.id}">Delete</button></div></td></tr>`).join("")}</tbody></table></div>`;

      list.querySelectorAll("[data-edit]").forEach(b =>
        b.addEventListener("click", () => editPublication(b.dataset.edit))
      );

      list.querySelectorAll("[data-delete]").forEach(b =>
        b.addEventListener("click", () => deletePublication(b.dataset.delete))
      );
    }

    $("statPublications").textContent =
      publications.filter(p => p.status === "published").length;

    return true;
  } catch (error) {
    list.textContent = "Publications could not be loaded.";
    return false;
  }
}
function clearEditor() { $("editorialForm").reset(); $("publicationId").value = ""; $("editor").innerHTML = ""; editingCoverUrl = ""; $("editorHeading").textContent = "Create an article or post"; }
function editPublication(id) {
  const p = publications.find(item => item.id === id); if (!p) return;
  $("publicationId").value = p.id; $("publicationTitle").value = p.title; $("publicationExcerpt").value = p.excerpt;
  $("publicationType").value = p.type; $("publicationStatus").value = p.status; $("editor").innerHTML = p.bodyHtml; editingCoverUrl = p.coverImageUrl || "";
  $("editorHeading").textContent = "Edit publication"; $("view-editorial").scrollIntoView({ behavior: "smooth" });
}
async function deletePublication(id) {
  if (!confirm("Permanently delete this publication?")) return;
  try { await api(`/editorial/admin/${id}`, { method: "DELETE" }); await loadPublications(); } catch (error) { alert(error.message); }
}
$("editorialForm").addEventListener("submit", async event => {
  event.preventDefault(); const button = $("savePublication"); const msg = $("editorMessage");
  const body = { title: $("publicationTitle").value.trim(), excerpt: $("publicationExcerpt").value.trim(), type: $("publicationType").value, status: $("publicationStatus").value, bodyHtml: $("editor").innerHTML, coverImageUrl: editingCoverUrl };
  if (!$("editor").innerText.trim()) return say(msg, "Write the article or post body first.", true);
  button.disabled = true; button.textContent = "Saving…";
  try {
    const coverFile = $("publicationCover").files[0];
    if (coverFile) { const form = new FormData(); form.append("image", coverFile); const uploaded = await api("/editorial/admin/image", { method: "POST", body: form }); body.coverImageUrl = uploaded.url; }
    const id = $("publicationId").value;
    if (id) await api(`/editorial/admin/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    else await api("/editorial/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    clearEditor(); say(msg, "Publication saved successfully."); await loadPublications();
  } catch (error) { say(msg, error.message, true); }
  finally { button.disabled = false; button.textContent = "Save publication"; }
});
$("resetEditor").addEventListener("click", clearEditor);
$("insertResourceRecommendation")?.addEventListener("click", () => {
  const id = $("resourceRecommendation").value;
  const resource = recommendationResources.find(item => String(item._id) === id);

  if (!resource) {
    say($("editorMessage"), "Choose a digital resource first.", true);
    return;
  }

  const href = `/content.html?id=${encodeURIComponent(id)}`;
  const isFree = resource.contentType === "free";

  const currencySymbols = {
    NGN: "₦",
    USD: "$",
    GBP: "£",
    EUR: "€",
    CAD: "CA$",
    AUD: "A$",
    ZAR: "R"
  };

  const currency = String(resource.priceCurrency || "NGN").toUpperCase();
  const symbol = currencySymbols[currency] || currency + " ";
  const amount = Number(resource.price);

  const priceLabel = isFree
    ? "Free resource"
    : Number.isFinite(amount)
      ? `${symbol}${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${currency}`
      : "Paid resource";

  const description = resource.description
    ? `<p>${escapeText(resource.description)}</p>`
    : "";

  const coverPath = String(resource.coverImageUrl || "").trim();
  let coverImageUrl = "";

  if (/^https?:\/\//i.test(coverPath)) {
    coverImageUrl = coverPath;
  } else if (coverPath.startsWith("/") && !coverPath.startsWith("//")) {
    coverImageUrl = `https://insight-library.onrender.com${coverPath}`;
  }

  const coverImage = coverImageUrl
    ? `<p><img src="${escapeText(coverImageUrl)}" alt="${escapeText(resource.title || "Recommended resource")}"></p>`
    : "";

  const card = `
    <blockquote class="resource-recommendation">
      <p><strong>Recommended resource</strong></p>
      ${coverImage}
      <h3>${escapeText(resource.title || "Digital resource")}</h3>
      ${description}
      <p><strong>${priceLabel === "Free resource" ? "FREE" : "PRICE: " + escapeText(priceLabel)}</strong></p>
      <p><a href="${href}">View resource details and access it →</a></p>
    </blockquote>
  `;

  $("editor").focus();
  document.execCommand("insertHTML", false, card);
  say($("editorMessage"), "Resource recommendation inserted. Save the publication to keep it.");
});
loadRecommendationResources();
document.querySelectorAll("[data-command]").forEach(button => button.addEventListener("click", () => { $("editor").focus(); document.execCommand(button.dataset.command, false, button.dataset.value || null); }));
$("insertImage").addEventListener("click", () => $("inlineImage").click());
$("inlineImage").addEventListener("change", async event => {
  const file = event.target.files[0]; if (!file) return;
  const data = new FormData(); data.append("image", file);
  try { const result = await api("/editorial/admin/image", { method: "POST", body: data }); $("editor").focus(); document.execCommand("insertHTML", false, `<p><img src="https://insight-library.onrender.com${result.url}" alt="Article image"></p>`); }
  catch (error) { alert(`Image upload failed: ${error.message}`); } finally { event.target.value = ""; }
});
function renderTransactions(rows) {
  const el = $("transactionTable");
  const successful = rows.filter(r => r.status === "successful");

  $("statPaid").textContent = successful.length;

  if (!rows.length) {
    el.textContent = "No transactions found.";
    return;
  }

  el.innerHTML = `<table><thead><tr><th>Buyer</th><th>Resource</th><th>Amount</th><th>Payment</th><th>Delivery</th><th>Paystack reference</th><th>Date</th></tr></thead><tbody>${rows.map(r => `<tr><td>${escapeText(r.buyer)}<br><small>${escapeText(r.email)}</small></td><td>${escapeText(r.content)}</td><td>${escapeText(r.currency)} ${Number(r.amount || 0).toLocaleString()}</td><td><span class="pill ${r.status === "successful" ? "success" : r.status === "failed" ? "failed" : ""}">${escapeText(r.status)}</span></td><td><span class="pill ${r.deliveryStatus === "delivered" ? "success" : r.deliveryStatus === "failed" ? "failed" : ""}">${escapeText(r.deliveryStatus || "not-paid")}</span>${r.deliveryError ? `<br><small>${escapeText(r.deliveryError)}</small>` : ""}</td><td>${escapeText(r.reference)}</td><td>${new Date(r.createdAt).toLocaleString()}</td></tr>`).join("")}</tbody></table>`;
}
async function loadTransactions() {
  $("statPaid").textContent = "0";

  try {
    renderTransactions(await api("/editorial/admin/transactions"));
    return true;
  } catch (error) {
    $("transactionTable").textContent = "Transactions could not be loaded.";
    return false;
  }
}
async function loadLogs() {
  $("statErrors").textContent = "0";

  try {
    const rows = await api("/editorial/admin/logs");
    $("statErrors").textContent = rows.length;

    $("logTable").innerHTML = rows.length
      ? `<table><thead><tr><th>Time</th><th>Status</th><th>Request</th><th>Message</th></tr></thead><tbody>${rows.map(r => `<tr><td>${new Date(r.createdAt).toLocaleString()}</td><td>${r.statusCode || "—"}</td><td>${escapeText(r.method || "")} ${escapeText(r.path || "")}</td><td>${escapeText(r.message)}</td></tr>`).join("")}</tbody></table>`
      : "No server errors have been recorded.";

    return true;
  } catch (error) {
    $("logTable").textContent = "Error logs could not be loaded.";
    return false;
  }
}
async function refreshDashboard() {
  const overview = $("overviewRecent");
  const refreshButton = $("refreshDashboard");

  refreshButton.disabled = true;
  refreshButton.textContent = "Refreshing…";

  $("statPublications").textContent = "—";
  $("statPaid").textContent = "—";
  $("statErrors").textContent = "—";

  overview.textContent = "Loading dashboard information…";

  try {
    const results = await Promise.all([
      loadPublications(),
      loadTransactions(),
      loadLogs()
    ]);

    const sections = [
      ["Publications", results[0]],
      ["Transactions", results[1]],
      ["Error logs", results[2]]
    ];

    const failed = sections.filter(([, success]) => !success);
    const report = sections
      .map(([name, success]) => `${name}: ${success ? "loaded" : "failed"}`)
      .join(" · ");

    overview.textContent = failed.length === 0
      ? `All dashboard sections loaded successfully. ${report}`
      : `Partial refresh: ${report}. Open the affected section and try again.`;

    overview.style.color = failed.length === 0 ? "#187442" : "#b42318";
  } finally {
    refreshButton.disabled = false;
    refreshButton.textContent = "↻ Refresh data";
  }
}
document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => {
  document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("active", b === button));
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("hidden", v.id !== `view-${button.dataset.view}`));
}));
$("refreshDashboard").addEventListener("click", refreshDashboard);
refreshDashboard();
