# Security notes and deployment checklist

## Secrets and infrastructure

- Keep MongoDB, JWT, Paystack, Backblaze, Gmail OAuth, and exchange-rate credentials in Render environment variables only.
- Use a long random `JWT_SECRET` (at least 32 characters). Rotating it invalidates all existing login tokens, so users will need to sign in again.
- Use a private B2 bucket and a bucket-scoped application key. The frontend receives neither B2 credentials nor Paystack's secret key.
- Restrict MongoDB network access to the API's required connections and use a database user with only the necessary database permissions.
- Configure `ALLOWED_ORIGINS` to the exact Cloudflare Pages origin (for example, `https://insight-library.pages.dev`). Keep the previous GitHub Pages origin only during migration if it is still needed.

## Authentication and payments

- Registration hashes passwords with bcrypt. Login returns a short-lived signed JWT; protected endpoints require `Authorization: Bearer <token>`.
- Password reset tokens are random, stored as SHA-256 hashes, expire after 15 minutes, and are single-use.
- Paystack payment success is never trusted from a browser redirect. The API verifies the transaction with Paystack and checks reference, status, amount, currency, customer email, and the logged-in user's pending purchase before granting access.
- Successful payment verification is idempotent: verifying the same completed purchase again does not create another purchase.

## Uploads and downloads

- Only authenticated administrators can upload files.
- Uploads are memory-limited, limited to three files per request, size-limited to 50 MB each, and checked against allowed MIME types and basic file signatures.
- Files are stored in B2 under generated object keys. Paid downloads require a successful purchase by the requesting user. Free downloads are limited to records explicitly marked free.
- Keep the B2 bucket private. Do not enable public bucket access as a workaround for frontend image or download display.

## Before production deployment

1. Back up MongoDB.
2. Configure all required Render environment variables and verify the existing Render service name/URL remains `insight-library.onrender.com`.
3. Rotate any credentials that may previously have been exposed outside Render.
4. Run `npm ci`, `npm run check`, and `npm test` in the deployment environment.
5. Deploy and test register/login, `/api/v1/auth/me`, content listing, admin upload, Paystack test-mode initialize/verify, purchased downloads, and free downloads.
6. If removing old creator records from MongoDB, run the guarded migration described in README only after confirming the backup.
