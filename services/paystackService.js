import axios from "axios";

const client = axios.create({
  baseURL: "https://api.paystack.co",
  timeout: 15000,
  headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` }
});

export async function initializePaystackTransaction(payload) {
  const { data } = await client.post("/transaction/initialize", payload);
  if (!data?.status || !data?.data?.reference || !data?.data?.authorization_url) {
    throw new Error("Paystack did not return a valid initialization response");
  }
  return data;
}

export async function verifyPaystackTransaction(reference) {
  const { data } = await client.get(`/transaction/verify/${encodeURIComponent(reference)}`);
  if (!data?.status || !data?.data) throw new Error("Paystack could not verify this transaction");
  return data.data;
}
