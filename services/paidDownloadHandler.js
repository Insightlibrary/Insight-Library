import { pipeline } from "node:stream/promises";

export function createPaidDownloadHandler({
  Purchase,
  Content,
  getPrivateObject,
  markDeliveryFailed,
  markDeliveryCompleted,
  streamFile = pipeline
}) {
  return async function paidDownloadHandler(req, res) {
    let purchase;
    let streamCompleted = false;

    try {
      const { contentId } = req.params;

      purchase = await Purchase.findOne({
        userId: req.user.id,
        contentId,
        status: "successful"
      });

      if (!purchase) {
        return res.status(403).json({
          message: "You have not purchased this content"
        });
      }

      const content = await Content.findOne({
        _id: contentId,
        isDeleted: { $ne: true }
      });

      if (!content) {
        return res.status(404).json({
          message: "Content not found"
        });
      }

      const file = await getPrivateObject(content.fileUrl);

      res.setHeader("Content-Type", file.ContentType || "application/octet-stream");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.attachment(content.fileUrl.split("/").pop() || "Insight-Library-content");

      await streamFile(file.Body, res);
      streamCompleted = true;

      await markDeliveryCompleted({
        Purchase,
        purchaseId: purchase._id,
        userId: req.user.id
      });
    } catch (error) {
      if (purchase && !streamCompleted) {
        await markDeliveryFailed({
          Purchase,
          purchaseId: purchase._id,
          userId: req.user.id
        }).catch(() => {});
      }

      throw error;
    }
  };
}
