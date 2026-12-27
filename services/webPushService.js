import { createPrivateKey, createSign, createECDH, randomBytes, createCipheriv, hkdfSync } from "node:crypto";
import PushSubscription from "../models/PushSubscription.js";

const b64url = (value) => Buffer.from(value).toString("base64url");
const fromB64url = (value) => Buffer.from(String(value).replace(/-/g, "+").replace(/_/g, "/"), "base64");
const configured = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);

// Browser push endpoints belong to known push providers. This allow-list prevents
// the server from being tricked into POSTing notifications to arbitrary URLs.
function parseTrustedEndpoint(value) {
  let endpoint;
  try { endpoint = new URL(value); }
  catch {
    const error = new Error("A valid browser push endpoint is required.");
    error.statusCode = 400;
    throw error;
  }
  const host = endpoint.hostname.toLowerCase();
  const trusted = host === "fcm.googleapis.com" || host === "android.googleapis.com" ||
    host.endsWith(".push.services.mozilla.com") || host === "push.services.mozilla.com" ||
    host.endsWith(".notify.windows.com") || host.endsWith(".push.apple.com");
  if (endpoint.protocol !== "https:" || !trusted || endpoint.username || endpoint.password) {
    const error = new Error("The browser push provider endpoint is not supported.");
    error.statusCode = 400;
    throw error;
  }
  return endpoint;
}

// Sign the short-lived VAPID authorization token for the push provider's origin.
function createVapidToken(audience) {
  const publicBytes = fromB64url(process.env.VAPID_PUBLIC_KEY);
  const privateBytes = fromB64url(process.env.VAPID_PRIVATE_KEY);
  if (publicBytes.length !== 65 || privateBytes.length !== 32) throw new Error("VAPID keys must be a P-256 public/private key pair.");
  const header = b64url(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const payload = b64url(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60, sub: process.env.VAPID_SUBJECT }));
  const signingInput = `${header}.${payload}`;
  const key = createPrivateKey({
    key: { kty: "EC", crv: "P-256", x: b64url(publicBytes.subarray(1, 33)), y: b64url(publicBytes.subarray(33, 65)), d: b64url(privateBytes) },
    format: "jwk"
  });
  const signer = createSign("SHA256");
  signer.update(signingInput);
  signer.end();
  return `${signingInput}.${signer.sign({ key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}

// Encrypt one payload according to RFC 8291 (aes128gcm content encoding).
function encryptPayload(subscription, payload) {
  const userPublicKey = fromB64url(subscription.keys.p256dh);
  const authSecret = fromB64url(subscription.keys.auth);
  if (userPublicKey.length !== 65 || authSecret.length < 16) throw new Error("Invalid Web Push subscription encryption keys.");

  const sender = createECDH("prime256v1");
  sender.generateKeys();
  const senderPublicKey = sender.getPublicKey();
  const sharedSecret = sender.computeSecret(userPublicKey);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), userPublicKey, senderPublicKey]);
  const inputKeyMaterial = Buffer.from(hkdfSync("sha256", sharedSecret, authSecret, keyInfo, 32));
  const salt = randomBytes(16);
  const cek = Buffer.from(hkdfSync("sha256", inputKeyMaterial, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", inputKeyMaterial, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  // 0x02 marks the final record in the aes128gcm encoding.
  const plaintext = Buffer.concat([Buffer.from(JSON.stringify(payload)), Buffer.from([2])]);
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096, 0);
  return Buffer.concat([salt, recordSize, Buffer.from([senderPublicKey.length]), senderPublicKey, encrypted]);
}

async function sendOne(subscription, payload) {
  const endpoint = parseTrustedEndpoint(subscription.endpoint);
  const body = encryptPayload(subscription, payload);
  const token = createVapidToken(`${endpoint.protocol}//${endpoint.host}`);
  return fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      "Authorization": `vapid t=${token}, k=${process.env.VAPID_PUBLIC_KEY}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      "TTL": "86400",
      "Urgency": "normal"
    },
    body
  });
}

// Send a publication alert to all current subscribers and remove expired endpoints.
export async function notifyNewPublication(publication) {
  if (!configured()) return { sent: 0, skipped: true, reason: "VAPID keys are not configured" };
  const subscribers = await PushSubscription.find().lean();
  const payload = {
    title: publication.title || "New on Insight Library",
    body: publication.excerpt || "A new article or post is now available.",
    url: `${(process.env.FRONTEND_URL || "https://insight-library.pages.dev").replace(/\/$/, "")}/articles/${encodeURIComponent(publication.slug)}/`,
    tag: `publication-${publication.slug}`
  };
  let sent = 0;
  await Promise.all(subscribers.map(async (subscription) => {
    try {
      const response = await sendOne(subscription, payload);
      if (response.status === 404 || response.status === 410) await PushSubscription.deleteOne({ _id: subscription._id });
      else if (response.ok) sent += 1;
      else console.warn(`Push provider returned ${response.status} for a subscriber.`);
    } catch (error) { console.warn("A publication notification could not be delivered:", error.message); }
  }));
  return { sent, total: subscribers.length, skipped: false };
}

export function getVapidPublicKey() {
  return configured() ? process.env.VAPID_PUBLIC_KEY : null;
}

export async function savePushSubscription(subscription, userAgent = "") {
  if (!subscription?.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
    const error = new Error("The browser supplied an invalid notification subscription.");
    error.statusCode = 400;
    throw error;
  }
  const endpoint = parseTrustedEndpoint(subscription.endpoint);
  await PushSubscription.findOneAndUpdate(
    { endpoint: endpoint.toString() },
    { $set: { keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth }, userAgent: String(userAgent).slice(0, 500), updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
    { upsert: true, new: true, runValidators: true }
  );
}

export async function removePushSubscription(endpointValue) {
  const endpoint = parseTrustedEndpoint(endpointValue);
  await PushSubscription.deleteOne({ endpoint: endpoint.toString() });
}
