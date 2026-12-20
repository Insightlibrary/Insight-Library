import mongoose from "mongoose";

// Stores operational failures so administrators can review them in the dashboard.
const adminLogSchema = new mongoose.Schema({
  level: { type: String, enum: ["error", "warning", "info"], default: "error" },
  message: { type: String, required: true, maxlength: 2000 },
  method: String,
  path: String,
  statusCode: Number,
  stack: { type: String, maxlength: 12000 },
}, { timestamps: true });
adminLogSchema.index({ createdAt: -1 });
export default mongoose.models.AdminLog || mongoose.model("AdminLog", adminLogSchema);
