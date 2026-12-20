import mongoose from "mongoose";

// Public articles and short posts live separately from paid digital resources.
const editorialSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  slug: { type: String, required: true, unique: true, index: true },
  excerpt: { type: String, required: true, trim: true, maxlength: 500 },
  bodyHtml: { type: String, required: true },
  type: { type: String, enum: ["article", "post"], default: "article" },
  status: { type: String, enum: ["draft", "published"], default: "draft", index: true },
  coverImageUrl: { type: String, default: "" },
  publishedAt: Date,
}, { timestamps: true });

export default mongoose.models.Editorial || mongoose.model("Editorial", editorialSchema);
