import { createHmac, timingSafeEqual } from "node:crypto";

const TOLERANCE_SECONDS = 300;
const SIGNATURE_PATTERN = /^[a-f0-9]{128}$/i;

function safeCompare(expected, received) {
  if (!SIGNATURE_PATTERN.test(received)) {
    return false;
  }

  const receivedBuffer = Buffer.from(received, "hex");

  return (
    expected.length === receivedBuffer.length &&
    timingSafeEqual(expected, receivedBuffer)
  );
}

export function verifyPaystackWebhookSignature({
  rawBody,
  paystackSignature,
  legacySignature,
  webhookSecrets = [],
  legacySecret,
  nowSeconds = Math.floor(Date.now() / 1000)
}) {
  if (!Buffer.isBuffer(rawBody)) {
    return false;
  }

  // Modern timestamped signature takes priority.
  if (typeof paystackSignature === "string" && paystackSignature.trim()) {
    const fields = paystackSignature.split(",");
    const timestamps = [];
    const signatures = [];

    for (const field of fields) {
      const separator = field.indexOf("=");

      if (separator === -1) continue;

      const name = field.slice(0, separator).trim();
      const value = field.slice(separator + 1).trim();

      if (name === "t") {
        timestamps.push(value);
      }

      if (name === "v1") {
        const colon = value.indexOf(":");

        if (colon > 0) {
          signatures.push({
            keyId: value.slice(0, colon),
            signature: value.slice(colon + 1)
          });
        }
      }
    }

    if (timestamps.length !== 1 || signatures.length === 0) {
      return false;
    }

    const timestampText = timestamps[0];

    if (!/^\d+$/.test(timestampText)) {
      return false;
    }

    const timestamp = Number(timestampText);

    if (
      !Number.isSafeInteger(timestamp) ||
      Math.abs(nowSeconds - timestamp) > TOLERANCE_SECONDS
    ) {
      return false;
    }

    const secrets = webhookSecrets.filter(
      secret => typeof secret === "string" && secret.length > 0
    );

    if (secrets.length === 0) {
      return false;
    }

    const expectedSignatures = secrets.map(secret =>
      createHmac("sha512", secret)
        .update(`${timestamp}.`)
        .update(rawBody)
        .digest()
    );

    return signatures.some(({ signature }) =>
      expectedSignatures.some(expected =>
        safeCompare(expected, signature)
      )
    );
  }

  // Legacy signature is accepted only when the modern header is absent.
  if (
    typeof legacySecret !== "string" ||
    !legacySecret ||
    typeof legacySignature !== "string" ||
    !SIGNATURE_PATTERN.test(legacySignature)
  ) {
    return false;
  }

  const expected = createHmac("sha512", legacySecret)
    .update(rawBody)
    .digest();

  return safeCompare(expected, legacySignature);
}
