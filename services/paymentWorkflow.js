import { randomUUID } from "node:crypto";

export async function createPurchaseAndInitialize({
  Purchase,
  initializePaystackTransaction,
  purchaseData,
  paystackPayload,
  createReference = randomUUID
}) {
  const reference = createReference();

  const purchase = new Purchase({
    ...purchaseData,
    paystackReference: reference,
    status: "pending"
  });

  // Persist before contacting the payment provider.
  await purchase.save();

  const paystackData = await initializePaystackTransaction({
    ...paystackPayload,
    reference
  });

  if (paystackData?.data?.reference !== reference) {
    throw new Error(
      "Paystack returned a reference that does not match the saved purchase."
    );
  }

  return {
    purchase,
    paystackData,
    reference
  };
}
