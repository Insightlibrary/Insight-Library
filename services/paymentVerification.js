export async function markPurchaseSuccessful({
  Purchase,
  purchaseId,
  userId
}) {
  const updatedPurchase = await Purchase.findOneAndUpdate(
    {
      _id: purchaseId,
      userId,
      status: "pending"
    },
    {
      $set: {
        status: "successful",
        paidAt: new Date(),
        deliveryStatus: "pending",
        deliveryError: ""
      }
    },
    {
      new: true,
      runValidators: true
    }
  );

  if (updatedPurchase) {
    return {
      outcome: "updated",
      purchase: updatedPurchase
    };
  }

  const currentPurchase = await Purchase.findOne({
    _id: purchaseId,
    userId
  }).select("status contentId");

  if (currentPurchase?.status === "successful") {
    return {
      outcome: "already-successful",
      purchase: currentPurchase
    };
  }

  return { outcome: "conflict" };
}
