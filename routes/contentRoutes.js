import { Router } from "express";
import { listContent, getContent, previewContent, coverContent } from "../controllers/contentController.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import validateObjectId from "../middleware/validateObjectId.js";

const router = Router();
router.get("/", asyncHandler(listContent));
router.get("/:id/preview", validateObjectId("id"), asyncHandler(previewContent));
router.get("/:id/cover", validateObjectId("id"), asyncHandler(coverContent));
router.get("/:id", validateObjectId("id"), asyncHandler(getContent));
export default router;
