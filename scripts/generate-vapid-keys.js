// Run with: node scripts/generate-vapid-keys.js
// Add the printed values to the Render environment dashboard, never to frontend code or Git.
import { createECDH, randomBytes } from "node:crypto";
const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
console.log("VAPID_PUBLIC_KEY=" + ecdh.getPublicKey().toString("base64url"));
console.log("VAPID_PRIVATE_KEY=" + ecdh.getPrivateKey().toString("base64url"));
console.log("VAPID_SUBJECT=mailto:YOUR-PUBLIC-CONTACT-EMAIL");
console.log("Keep VAPID_PRIVATE_KEY secret. Do not commit it or place it in browser JavaScript.");
