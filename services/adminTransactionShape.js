export function shapeAdminTransaction(p) {
  const deliveryStatus =
    p.deliveryStatus ||
    (p.status === "successful" ? "not-tracked" : "not-paid");

  return {
    id: String(p._id),
    buyer: p.userId?.name || p.userId?.email || "Unknown",
    email: p.userId?.email || "",
    content: p.contentId?.title || "Deleted resource",
    reference: p.paystackReference,
    amount: p.transactionAmount ?? p.amount,
    currency: p.transactionCurrency || p.currency,
    status: p.status,
    deliveryStatus,
    deliveryError:
      p.status === "successful" && deliveryStatus === "failed"
        ? "Delivery failed. Investigate server logs."
        : "",
    deliveredAt: p.deliveredAt,
    createdAt: p.createdAt,
    paidAt: p.paidAt
  };
}
