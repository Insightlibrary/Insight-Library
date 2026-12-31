export async function markDeliveryFailed({
  Purchase,
  purchaseId,
  userId
}) {
  return Purchase.updateOne(
    {
      _id: purchaseId,
      userId,
      status: "successful",
      deliveryStatus: { $ne: "delivered" }
    },
    {
      $set: {
        deliveryStatus: "failed",
        deliveryError: "Private file retrieval or streaming failed."
      }
    }
  );
}

export async function markDeliveryCompleted({
  Purchase,
  purchaseId,
  userId
}) {
  return Purchase.updateOne(
    {
      _id: purchaseId,
      userId,
      status: "successful"
    },
    {
      $set: {
        deliveryStatus: "delivered",
        deliveredAt: new Date(),
        deliveryError: ""
      }
    }
  );
}
