const uploadForm = document.getElementById("uploadForm");
const message = document.getElementById("message");


// ==================================================
// FREE / PAID CONTENT
// ==================================================

const contentType =
  document.getElementById("contentType");

const priceSection =
  document.getElementById("priceSection");


// Show or hide price depending on content type
contentType.addEventListener("change", () => {

  if (contentType.value === "free") {

    priceSection.style.display = "none";

  } else {

    priceSection.style.display = "block";

  }

});


// ==================================================
// PREVIEW SETTINGS
// ==================================================

const previewEnabled =
  document.getElementById("previewEnabled");

const previewSettings =
  document.getElementById("previewSettings");

const previewFile =
  document.getElementById("previewFile");

const previewPages =
  document.getElementById("previewPages");


// Show or hide preview settings
previewEnabled.addEventListener("change", () => {

  if (previewEnabled.checked) {

    previewSettings.style.display = "block";

  } else {

    previewSettings.style.display = "none";

    previewFile.value = "";

    previewPages.value = "";

  }

});


// ==================================================
// UPLOAD FORM
// ==================================================

uploadForm.addEventListener("submit", async (event) => {

  event.preventDefault();


  // ==================================================
  // CHECK LOGIN
  // ==================================================

  const token = localStorage.getItem("token");

  if (!token) {

    message.textContent =
      "Please login first.";

    return;

  }


  // ==================================================
  // GET BASIC INFORMATION
  // ==================================================

  const title =
    document.getElementById("title").value.trim();

  const description =
    document.getElementById("description").value.trim();

  const selectedContentType =
    contentType.value;

  const price =
    document.getElementById("price").value;

const priceCurrency =
  document.getElementById("priceCurrency").value;

  // ==================================================
  // GET MAIN FILE
  // ==================================================

  const mainFile =
    document.getElementById("file").files[0];


  // ==================================================
  // BASIC VALIDATION
  // ==================================================

  if (!title || !description) {

    message.textContent =
      "Please fill in all required fields.";

    return;

  }


  if (!mainFile) {

    message.textContent =
      "Please select the main content file.";

    return;

  }


  // ==================================================
  // CHECK FREE / PAID CONTENT
  // ==================================================

  if (
    selectedContentType !== "free" &&
    selectedContentType !== "paid"
  ) {

    message.textContent =
      "Please choose whether this content is free or paid.";

    return;

  }


  // ==================================================
// CHECK PAID CONTENT PRICE
// ==================================================

if (
  selectedContentType === "paid" &&
  (!price || Number(price) <= 0)
) {

  message.textContent =
    "Please enter a valid price for paid content.";

  return;

}

  // ==================================================
  // PREVIEW VALIDATION
  // ==================================================

  if (previewEnabled.checked) {

    if (!previewFile.files[0]) {

      message.textContent =
        "Please select a preview PDF.";

      return;

    }


    if (
      !previewPages.value ||
      Number(previewPages.value) < 1
    ) {

      message.textContent =
        "Please enter the number of preview pages.";

      return;

    }

  }


  // ==================================================
  // GET OPTIONAL FILES
  // ==================================================

  const coverFile =
    document.getElementById("cover").files[0];


  // ==================================================
  // CREATE FORM DATA
  // ==================================================

  const formData = new FormData();


  // ==================================================
  // BASIC INFORMATION
  // ==================================================

  formData.append(
    "title",
    title
  );

  formData.append(
    "description",
    description
  );

  formData.append(
    "contentType",
    selectedContentType
  );

  formData.append(
    "price",
    selectedContentType === "free"
      ? "0"
      : price
  );

formData.append(
  "priceCurrency",
  selectedContentType === "free"
    ? "NGN"
    : priceCurrency
);

  // ==================================================
  // MAIN FILE
  // ==================================================

  formData.append(
    "file",
    mainFile
  );


  // ==================================================
  // PREVIEW
  // ==================================================

  formData.append(
    "previewEnabled",
    previewEnabled.checked
      ? "true"
      : "false"
  );


  if (previewEnabled.checked) {

    formData.append(
      "previewFile",
      previewFile.files[0]
    );

    formData.append(
      "previewPages",
      previewPages.value
    );

  } else {

    formData.append(
      "previewPages",
      "0"
    );

  }


  // ==================================================
  // COVER IMAGE
  // ==================================================

  if (coverFile) {

    formData.append(
      "cover",
      coverFile
    );

  }


  // ==================================================
  // SHOW UPLOADING MESSAGE
  // ==================================================

  message.textContent =
    "Uploading content...";


  // ==================================================
  // SEND TO RENDER BACKEND
  // ==================================================

  try {

    const response = await fetch(
      "https://insight-library.onrender.com/api/admin/content/upload",
      {

        method: "POST",

        headers: {

          "Authorization":
            `Bearer ${token}`

        },

        body: formData

      }
    );


    // ==================================================
    // READ SERVER RESPONSE
    // ==================================================

    const data =
      await response.json();


    // ==================================================
    // CHECK FOR ERROR
    // ==================================================

    if (!response.ok) {

      throw new Error(
        data.message ||
        data.error ||
        "Upload failed"
      );

    }


    // ==================================================
    // SUCCESS
    // ==================================================

    message.textContent =
      "Content uploaded successfully!";

    // Tell the resource manager to refresh its table after a successful upload.
    document.dispatchEvent(new Event("insight-resource-uploaded"));


    uploadForm.reset();


    // Reset price section
    priceSection.style.display = "block";


    // Hide preview settings again
    previewSettings.style.display = "none";


    console.log(
      "Upload response:",
      data
    );


  } catch (error) {

    console.error(
      "UPLOAD ERROR:",
      error
    );


    message.textContent =
      "Upload failed: " +
      error.message;

  }

});



// ============================================================================
// EXISTING DIGITAL RESOURCE MANAGEMENT (LIST, EDIT AND SOFT-DELETE)
// ============================================================================
// This section is deliberately kept separate from the upload code above.
// The upload form still uses its original /upload endpoint and FormData fields.
// These management requests use the following backend endpoints:
//   GET    /api/admin/content       -> { success, count, contents: [...] }
//   PATCH  /api/admin/content/:id   -> update resource details
//   DELETE /api/admin/content/:id   -> remove resource from the catalogue
// The backend must implement these routes and protect them with auth + admin.
// Deletion should be a backend soft-delete (isDeleted=true), not B2 file deletion.

const resourceApiBase = "https://insight-library.onrender.com/api/admin/content";

// Keep the last list in memory so Edit can use the resource already loaded.
// We do not make a separate GET /:id request because the API need not have one.
let resourceRecords = [];

// Collect the elements used by this management section.
const resourceTableBody = document.getElementById("resourceTableBody");
const resourceMessage = document.getElementById("resourceMessage");
const refreshResourcesButton = document.getElementById("refreshResources");
const editContentForm = document.getElementById("editContentForm");
const editContentMessage = document.getElementById("editContentMessage");
const editContentType = document.getElementById("editContentType");
const editPriceSection = document.getElementById("editPriceSection");

// Display a message without interpreting it as HTML.
function showResourceMessage(text, isError = false) {
  resourceMessage.textContent = text;
  resourceMessage.style.color = isError ? "#b42318" : "#174ea6";
}

function showEditMessage(text, isError = false) {
  editContentMessage.textContent = text;
  editContentMessage.style.color = isError ? "#b42318" : "#187442";
}

// Escape values before placing resource data inside table HTML.
// Resource titles/descriptions come from a database, so never trust them as HTML.
function escapeResourceHtml(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

// Read the same JWT that the existing upload form and admin dashboard use.
function getResourceAdminToken() {
  return localStorage.getItem("token");
}

// Shared request helper for the resource management endpoints.
async function resourceApiRequest(url, options = {}) {
  const token = getResourceAdminToken();

  if (!token) {
    throw new Error("Your login session is missing. Please log in again.");
  }

  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });

  // Some server errors may return non-JSON. Handle that without hiding the status.
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || data.error || `Request failed (${response.status})`);
  }

  return data;
}

// Format a date safely. A missing/invalid date should not break the table.
function formatResourceDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

// Format price for display. Free resources are shown as FREE.
function formatResourcePrice(resource) {
  if (resource.contentType === "free") return "FREE";
  const currency = resource.priceCurrency || "NGN";
  const price = Number(resource.price);
  return `${escapeResourceHtml(currency)} ${Number.isFinite(price) ? price.toLocaleString() : "—"}`;
}

// Load all active resources from the protected admin endpoint.
async function loadMainResources() {
  if (!resourceTableBody) return;

  resourceTableBody.innerHTML = '<tr><td colspan="5">Loading resources…</td></tr>';
  showResourceMessage("Loading digital resources…");

  try {
    const data = await resourceApiRequest(resourceApiBase);

    // The backend route should return an array in data.contents.
    if (!Array.isArray(data.contents)) {
      throw new Error("The resource API response did not contain a contents array.");
    }

    resourceRecords = data.contents;

    if (resourceRecords.length === 0) {
      resourceTableBody.innerHTML = '<tr><td colspan="5">No active digital resources found.</td></tr>';
      showResourceMessage("There are currently no active resources.");
      return;
    }

    // Build each table row. All database text is escaped before rendering.
    resourceTableBody.innerHTML = resourceRecords.map(resource => {
      const id = escapeResourceHtml(resource._id || "");
      const title = escapeResourceHtml(resource.title || "Untitled resource");
      const type = escapeResourceHtml(resource.contentType || "unknown");
      const price = formatResourcePrice(resource);
      const created = formatResourceDate(resource.createdAt);

      return `
        <tr>
          <td><strong>${title}</strong></td>
          <td>${type}</td>
          <td>${price}</td>
          <td>${escapeResourceHtml(created)}</td>
          <td>
            <div class="row-actions">
              <button type="button" class="secondary" data-resource-action="edit" data-resource-id="${id}">Edit</button>
              <button type="button" class="danger" data-resource-action="delete" data-resource-id="${id}">Delete</button>
            </div>
          </td>
        </tr>`;
    }).join("");

    showResourceMessage(`${resourceRecords.length} resource(s) loaded.`);
  } catch (error) {
    console.error("Could not load digital resources:", error);
    resourceTableBody.innerHTML = `<tr><td colspan="5">${escapeResourceHtml(error.message)}</td></tr>`;
    showResourceMessage(error.message, true);
  }
}

// Open the edit form and fill it with the selected resource's current values.
function openResourceEditor(resource) {
  document.getElementById("editContentId").value = resource._id || "";
  document.getElementById("editContentTitle").value = resource.title || "";
  document.getElementById("editContentDescription").value = resource.description || "";
  document.getElementById("editContentType").value = resource.contentType || "paid";
  document.getElementById("editContentPrice").value = resource.price ?? "";
  document.getElementById("editPriceCurrency").value = resource.priceCurrency || "NGN";
  document.getElementById("editPreviewEnabled").checked = Boolean(resource.previewEnabled);
  document.getElementById("editPreviewPages").value = resource.previewPages || "";

  // Free resources do not have a price, so hide those fields.
  editPriceSection.style.display = editContentType.value === "free" ? "none" : "block";

  showEditMessage("");
  editContentForm.classList.remove("hidden");
  editContentForm.scrollIntoView({ behavior: "smooth", block: "start" });
}

// Change the price controls when the administrator switches paid/free.
editContentType?.addEventListener("change", () => {
  const isFree = editContentType.value === "free";
  editPriceSection.style.display = isFree ? "none" : "block";
});

// Use one click listener for all Edit/Delete buttons, including after refresh.
resourceTableBody?.addEventListener("click", async event => {
  const button = event.target.closest("button[data-resource-action]");
  if (!button) return;

  const resourceId = button.dataset.resourceId;
  const action = button.dataset.resourceAction;

  if (action === "edit") {
    const resource = resourceRecords.find(item => String(item._id) === resourceId);
    if (!resource) {
      showResourceMessage("That resource is no longer in the loaded list. Refresh and try again.", true);
      return;
    }
    openResourceEditor(resource);
    return;
  }

  if (action === "delete") {
    await deleteMainResource(resourceId);
  }
});

// Save changes to the resource metadata. No file is uploaded by this request.
editContentForm?.addEventListener("submit", async event => {
  event.preventDefault();

  const id = document.getElementById("editContentId").value;
  const title = document.getElementById("editContentTitle").value.trim();
  const description = document.getElementById("editContentDescription").value.trim();
  const contentTypeValue = editContentType.value;
  const priceValue = document.getElementById("editContentPrice").value;
  const priceCurrencyValue = document.getElementById("editPriceCurrency").value;
  const previewEnabledValue = document.getElementById("editPreviewEnabled").checked;
  const previewPagesValue = document.getElementById("editPreviewPages").value;
  const saveButton = document.getElementById("saveContentChanges");

  if (!id || !title || !description) {
    showEditMessage("Title and description are required.", true);
    return;
  }

  if (contentTypeValue === "paid" && (!priceValue || !Number.isFinite(Number(priceValue)) || Number(priceValue) <= 0)) {
    showEditMessage("Enter a valid price greater than zero for a paid resource.", true);
    return;
  }

  if (previewEnabledValue && (!previewPagesValue || Number(previewPagesValue) < 1)) {
    showEditMessage("Enter at least one preview page when preview is enabled.", true);
    return;
  }

  // Do not allow enabling a preview if the resource currently has no preview PDF.
  const currentResource = resourceRecords.find(item => String(item._id) === id);
  if (previewEnabledValue && currentResource && !currentResource.previewFileUrl) {
    showEditMessage("This resource has no preview PDF uploaded. Upload/replace the preview file before enabling preview.", true);
    return;
  }

  const payload = {
    title,
    description,
    contentType: contentTypeValue,
    price: contentTypeValue === "free" ? 0 : Number(priceValue),
    priceCurrency: contentTypeValue === "free" ? "NGN" : priceCurrencyValue,
    previewEnabled: previewEnabledValue,
    previewPages: previewEnabledValue ? Number(previewPagesValue) : 0
  };

  saveButton.disabled = true;
  saveButton.textContent = "Saving…";
  showEditMessage("Saving resource changes…");

  try {
    await resourceApiRequest(`${resourceApiBase}/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    showEditMessage("Resource details updated successfully.");
    editContentForm.classList.add("hidden");
    await loadMainResources();
  } catch (error) {
    console.error("Resource update failed:", error);
    showEditMessage(error.message, true);
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save changes";
  }
});

// Cancel editing without sending anything to the backend.
document.getElementById("cancelContentEdit")?.addEventListener("click", () => {
  editContentForm.reset();
  editContentForm.classList.add("hidden");
  showEditMessage("");
});

// Ask for confirmation before removing a resource from the active catalogue.
async function deleteMainResource(resourceId) {
  const resource = resourceRecords.find(item => String(item._id) === resourceId);
  const name = resource?.title || "this resource";

  // This confirmation helps prevent accidental deletion.
  if (!window.confirm(`Remove “${name}” from the active resource catalogue?`)) return;

  try {
    showResourceMessage("Removing resource…");
    await resourceApiRequest(`${resourceApiBase}/${encodeURIComponent(resourceId)}`, {
      method: "DELETE"
    });

    showResourceMessage("Resource removed from the active catalogue.");
    if (document.getElementById("editContentId").value === resourceId) {
      editContentForm.classList.add("hidden");
    }
    await loadMainResources();
  } catch (error) {
    console.error("Resource delete failed:", error);
    showResourceMessage(error.message, true);
  }
}

// Refresh button: reload the resource list from MongoDB through the API.
refreshResourcesButton?.addEventListener("click", loadMainResources);

// When a new upload succeeds, refresh the resource table automatically.
// The existing upload handler above dispatches this event after success.
document.addEventListener("insight-resource-uploaded", loadMainResources);

// Load the resource table when this script starts.
loadMainResources();
