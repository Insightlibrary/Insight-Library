import Content from "../models/Content.js";

export function listPublishedContent() {
  return Content.find({ isDeleted: { $ne: true } }).sort({ createdAt: -1 }).lean();
}

export async function findPublishedContentById(id) {
  return Content.findOne({ _id: id, isDeleted: { $ne: true } }).lean();
}
