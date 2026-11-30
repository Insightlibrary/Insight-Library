import { listPublishedContent, findPublishedContentById } from "../services/contentService.js";
import { getPrivateObject } from "../services/b2StorageService.js";

function publicContent(content) {
  if (!content) return null;
  const id = String(content._id);
  return {
    _id: id,
    title: content.title,
    description: content.description,
    contentType: content.contentType,
    price: content.price,
    priceCurrency: content.priceCurrency,
    fileName: content.fileName || "",
    fileType: content.fileType || "application/octet-stream",
    fileSizeBytes: Number(content.fileSizeBytes) || 0,
    previewEnabled: Boolean(content.previewEnabled && content.previewFileUrl),
    previewPages: content.previewEnabled ? content.previewPages : 0,
    coverImageUrl: content.coverImageUrl ? `/api/contents/${id}/cover` : "",
    previewFileUrl: content.previewEnabled && content.previewFileUrl ? `/api/contents/${id}/preview` : "",
    createdAt: content.createdAt
  };
}

export async function listContent(req, res) {
  const contents = await listPublishedContent();
  res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=120");
  res.json(contents.map(publicContent));
}

export async function getContent(req, res) {
  const content = await findPublishedContentById(req.params.id);
  if (!content) return res.status(404).json({ success: false, message: "Content not found" });
  res.json(publicContent(content));
}

async function streamStoredFile(res, key, contentType, disposition = "inline") {
  const object = await getPrivateObject(key);
  res.set({
    "Content-Type": contentType || object.ContentType || "application/octet-stream",
    "Content-Disposition": `${disposition}; filename="${disposition === "inline" ? "insight-library-preview.pdf" : "insight-library-cover"}"`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=300"
  });
  if (object.ContentLength) res.set("Content-Length", String(object.ContentLength));
  if (object.Body && typeof object.Body.pipe === "function") return object.Body.pipe(res);
  if (object.Body?.transformToByteArray) {
    const bytes = await object.Body.transformToByteArray();
    return res.end(Buffer.from(bytes));
  }
  return res.status(502).json({ success: false, message: "The stored file could not be streamed" });
}

export async function previewContent(req, res) {
  const content = await findPublishedContentById(req.params.id);
  if (!content || !content.previewEnabled || !content.previewFileUrl) {
    return res.status(404).json({ success: false, message: "A preview is not available for this resource" });
  }
  return streamStoredFile(res, content.previewFileUrl, "application/pdf", "inline");
}

export async function coverContent(req, res) {
  const content = await findPublishedContentById(req.params.id);
  if (!content || !content.coverImageUrl) {
    return res.status(404).json({ success: false, message: "Cover image not found" });
  }
  const extension = content.coverImageUrl.toLowerCase().split(".").pop();
  const type = extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : "image/jpeg";
  return streamStoredFile(res, content.coverImageUrl, type, "inline");
}
