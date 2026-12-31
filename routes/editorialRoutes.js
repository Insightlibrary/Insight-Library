import { Router } from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import Editorial from "../models/Editorial.js";
import Purchase from "../models/Purchase.js";
import { shapeAdminTransaction } from "../services/adminTransactionShape.js";
import AdminLog from "../models/AdminLog.js";
import auth from "../middleware/auth.js";
import admin from "../middleware/admin.js";
import { uploadPrivateObject, getPrivateObject } from "../services/b2StorageService.js";
import { submitIndexNow } from "../services/indexNowService.js";
import { notifyNewPublication } from "../services/webPushService.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
// Small allow-list sanitizer: discard dangerous elements, event handlers and unsafe URL schemes.
const safeHtml = (input) => {
  let html = String(input || "").replace(/<(script|style|iframe|object|embed|form|svg|math)[\s\S]*?<\/\1\s*>/gi, "");
  html = html.replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  html = html.replace(/\s+(style|srcdoc)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  return html.replace(/<\/?([a-z0-9-]+)([^>]*)>/gi, (whole, rawTag, rawAttrs) => {
    const tag = rawTag.toLowerCase();
    const allowed = ["p","br","h2","h3","h4","strong","b","em","i","u","ul","ol","li","blockquote","a","img","hr"];
    if (!allowed.includes(tag)) return "";
    if (whole.startsWith("</")) return ["br","img","hr"].includes(tag) ? "" : `</${tag}>`;
    const attrs = []; const pattern = /([a-z-]+)\s*=\s*("([^"]*)"|'([^']*)')/gi; let match;
    while ((match = pattern.exec(rawAttrs))) {
      const name = match[1].toLowerCase(); const value = match[3] ?? match[4] ?? "";
      if (name === "class") {
        if (tag === "blockquote" && value === "resource-recommendation") {
          attrs.push('class="resource-recommendation"');
        }
        continue;
      }
      if (!["href","src","alt","title"].includes(name)) continue;
      if ((name === "href" || name === "src") && !/^(https?:\/\/|\/)/i.test(value)) continue;
      attrs.push(`${name}="${value.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;")}"`);
    }
    if (tag === "a") attrs.push('target="_blank"','rel="noopener noreferrer"');
    return `<${tag}${attrs.length ? " " + attrs.join(" ") : ""}>`;
  });
};
const slugify = (value) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 150) || "publication";
const publicShape = (item) => ({ id: String(item._id), title: item.title, slug: item.slug, excerpt: item.excerpt, bodyHtml: item.bodyHtml, type: item.type, coverImageUrl: item.coverImageUrl, publishedAt: item.publishedAt, createdAt: item.createdAt, updatedAt: item.updatedAt });

// Public browser routes: no account or token is required.
router.get("/", async (req, res) => {
  // Homepage cards need only summaries; keep full article HTML for the read route.
  const rows = await Editorial.find({ status: "published" }).select("title slug excerpt type coverImageUrl publishedAt createdAt").sort({ publishedAt: -1, createdAt: -1 }).lean();
  res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=120");
  res.json(rows.map((item) => ({ id: String(item._id), title: item.title, slug: item.slug, excerpt: item.excerpt, type: item.type, coverImageUrl: item.coverImageUrl, publishedAt: item.publishedAt, createdAt: item.createdAt })));
});
router.get("/read/:slug", async (req, res) => {
  const item = await Editorial.findOne({ slug: req.params.slug, status: "published" }).lean();
  if (!item) return res.status(404).json({ success: false, message: "Publication not found" });
  res.json(publicShape(item));
});

// Every route below this line requires a signed-in administrator.
router.use("/admin", auth, admin);
router.get("/admin", async (req, res) => res.json((await Editorial.find().sort({ updatedAt: -1 }).lean()).map(publicShape)));
router.post("/admin", async (req, res) => {
  const { title, excerpt, bodyHtml, type = "article", status = "draft", coverImageUrl = "" } = req.body;
  if (!title?.trim() || !excerpt?.trim() || !bodyHtml?.trim()) return res.status(400).json({ message: "Title, excerpt and article body are required" });
  if (!["article", "post"].includes(type) || !["draft", "published"].includes(status)) return res.status(400).json({ message: "Invalid publication type or status" });
  const base = slugify(title); let slug = base; let suffix = 2;
  while (await Editorial.exists({ slug })) slug = `${base}-${suffix++}`;
  const item = await Editorial.create({ title: title.trim(), slug, excerpt: excerpt.trim(), bodyHtml: safeHtml(bodyHtml), type, status, coverImageUrl, publishedAt: status === "published" ? new Date() : undefined });
  if (status === "published") {
    const url = `${(process.env.FRONTEND_URL || "https://insight-library.pages.dev").replace(/\/$/, "")}/articles/${encodeURIComponent(item.slug)}/`;
    void submitIndexNow([url]).catch((error) => console.warn("Publication saved, but IndexNow submission failed:", error.message));
    void notifyNewPublication(item).catch((error) => console.warn("Publication saved, but push notifications could not be sent:", error.message));
  }
  res.status(201).json({ message: "Publication saved", publication: publicShape(item) });
});
router.patch("/admin/:id", async (req, res) => {
  const item = await Editorial.findById(req.params.id);
  if (!item) return res.status(404).json({ message: "Publication not found" });
  const wasPublished = item.status === "published";
  const previous = {
    title: item.title,
    excerpt: item.excerpt,
    bodyHtml: item.bodyHtml,
    type: item.type,
    coverImageUrl: item.coverImageUrl
  };
  const { title, excerpt, bodyHtml, type, status, coverImageUrl } = req.body;
  if (title !== undefined) item.title = String(title).trim();
  if (excerpt !== undefined) item.excerpt = String(excerpt).trim();
  if (bodyHtml !== undefined) item.bodyHtml = safeHtml(bodyHtml);
  if (type !== undefined && ["article", "post"].includes(type)) item.type = type;
  if (status !== undefined && ["draft", "published"].includes(status)) { if (status === "published" && item.status !== "published") item.publishedAt = new Date(); item.status = status; }
  if (coverImageUrl !== undefined) item.coverImageUrl = coverImageUrl;
  await item.save();
  const becamePublished = item.status === "published" && !wasPublished;
  const publicContentChanged = wasPublished &&
    ["title", "excerpt", "bodyHtml", "type", "coverImageUrl"]
      .some((field) => item[field] !== previous[field]);

  if (becamePublished || (item.status === "published" && publicContentChanged)) {
    const url = `${(process.env.FRONTEND_URL || "https://insight-library.pages.dev").replace(/\/$/, "")}/articles/${encodeURIComponent(item.slug)}/`;
    void submitIndexNow([url]).catch((error) => console.warn("Publication updated, but IndexNow submission failed:", error.message));

    if (becamePublished) {
      void notifyNewPublication(item).catch((error) => console.warn("Publication updated, but push notifications could not be sent:", error.message));
    }
  }
  res.json({ message: "Publication updated", publication: publicShape(item) });
});
router.delete("/admin/:id", async (req, res) => {
  const item = await Editorial.findByIdAndDelete(req.params.id);
  if (!item) return res.status(404).json({ message: "Publication not found" });

  if (item.status === "published") {
    const url = `${(process.env.FRONTEND_URL || "https://insight-library.pages.dev").replace(/\/$/, "")}/articles/${encodeURIComponent(item.slug)}/`;
    void submitIndexNow([url]).catch((error) => console.warn("Publication deleted, but IndexNow submission failed:", error.message));
  }

  res.json({ message: "Publication deleted" });
});
router.post("/admin/image", upload.single("image"), async (req, res) => {
  const file = req.file;
  if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) return res.status(400).json({ message: "Choose a JPG, PNG or WebP image" });
  const signatures = { "image/jpeg": file.buffer[0] === 255 && file.buffer[1] === 216, "image/png": file.buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])), "image/webp": file.buffer.subarray(0,4).toString() === "RIFF" && file.buffer.subarray(8,12).toString() === "WEBP" };
  if (!signatures[file.mimetype]) return res.status(400).json({ message: "Image file signature is invalid" });
  const ext = file.mimetype.split("/")[1].replace("jpeg", "jpg"); const key = `editorial/${randomUUID()}.${ext}`;
  await uploadPrivateObject({ key, body: file.buffer, contentType: file.mimetype });
  res.status(201).json({ url: `/api/editorial/image/${key.split("/").pop()}` });
});
router.get("/image/:filename", async (req, res) => {
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(req.params.filename)) return res.sendStatus(404);
  const key = `editorial/${req.params.filename}`; const object = await getPrivateObject(key);
  res.set({ "Content-Type": object.ContentType || "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" });
  if (object.Body?.pipe) return object.Body.pipe(res);
  const bytes = await object.Body.transformToByteArray(); res.end(Buffer.from(bytes));
});
router.get("/admin/transactions", async (req, res) => {
  const rows = await Purchase.find().populate("userId", "name email").populate("contentId", "title").sort({ createdAt: -1 }).limit(300).lean();
  res.json(rows.map(shapeAdminTransaction));
});
function sanitizeAdminLogPath(value) {
  const rawPath = String(value || "/")
    .split(/[?#]/, 1)[0]
    .replace(/[\u0000-\u001f\u007f]/g, "");

  return rawPath
    .split("/")
    .map((segment) => {
      if (
        segment.length >= 24 ||
        /^[^/]+@[^/]+\.[^/]+$/.test(segment)
      ) {
        return "[redacted]";
      }

      return segment;
    })
    .join("/")
    .slice(0, 500);
}

export async function fetchAdminLogs(AdminLogModel = AdminLog) {
  const rows = await AdminLogModel.find()
    .select("-stack")
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  return rows.map((row) => ({
    level: ["error", "warning", "info"].includes(row.level)
      ? row.level
      : "error",
    message: Number(row.statusCode) >= 500
      ? "An internal server error occurred."
      : "A request or operational event failed.",
    method: /^[A-Z]{1,12}$/.test(String(row.method || "").toUpperCase())
      ? String(row.method).toUpperCase()
      : "",
    path: sanitizeAdminLogPath(row.path),
    statusCode: Number.isInteger(row.statusCode)
      ? row.statusCode
      : null,
    createdAt: row.createdAt || null
  }));
}

router.get("/admin/logs", async (req, res) => {
  res.json(await fetchAdminLogs());
});
export default router;
