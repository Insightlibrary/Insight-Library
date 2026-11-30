# Insight-Library

Insight-Library is a GitHub Pages frontend backed by one Node.js/Express API hosted on Render. Browser code calls the Render API at `https://insight-library.onrender.com`; it does not connect directly to MongoDB, Paystack, or Backblaze B2.

## Backend layout

- `server.js` — loads environment variables, checks required secrets, connects MongoDB, and starts the HTTP server.
- `app.js` — configures Express, CORS, security headers, body limits, logging, rate limits, routes, and error handling.
- `routes/` — defines the public API endpoints.
- `controllers/` — handles request/response work.
- `services/` — authentication, content queries, Paystack calls, and Backblaze storage operations.
- `middleware/` — JWT authentication, admin authorization, rate limiting, validation, security headers, and centralized errors.
- `models/` — MongoDB/Mongoose schemas.
- `config/` — external service clients.

The backend uses ES Modules (`import` / `export`). The `index.js` file remains only as a compatibility entry point for the older `node index.js` command; the recommended command is `npm start`.

## Run in Termux

```sh
npm ci
cp .env.example .env
# Edit .env and enter your own secret values
npm run check
npm test
npm run dev
```

Use Node.js 20 or newer. Never upload `.env` or put private keys in frontend JavaScript. Rotating `JWT_SECRET` logs out all currently signed-in users. See [SECURITY.md](SECURITY.md) for the production checklist.

## Render configuration

The Render service name is intentionally kept as `Insight-Library` so the existing `insight-library.onrender.com` address remains the expected API host. Configure the variables from `.env.example` in Render's Environment page. Required production values are `MONGO_URI`, `JWT_SECRET` (at least 32 characters), `PAYSTACK_SECRET_KEY`, `B2_KEY_ID`, `B2_APPLICATION_KEY`, and `B2_BUCKET_NAME`. Set `ALLOWED_ORIGINS=https://insightlibrary.github.io`. Set `FRONTEND_URL=https://insightlibrary.github.io/Insight-Library` for password reset links.

Use a private Backblaze B2 bucket and an application key restricted to that bucket with only the read/write permissions this API needs. The browser must never receive B2 or Paystack secret keys. Configure Paystack's callback URL as the GitHub Pages `payment-success.html` page.

## Creator-system database cleanup

The unfinished creator routes, models, role, and upload metadata have been removed from the application. Existing MongoDB documents and collections are not changed automatically. After taking a MongoDB backup, run this one-time destructive migration if you want to erase the old creator records too:

```sh
CONFIRM_CREATOR_DATA_DELETION=true npm run migrate:remove-creators
```

It converts existing `creator` user roles to `user`, removes `ownerId` and `socialLinks` from content documents, and drops the three creator-system collections if they exist. Do not run it until you have confirmed the backup.

## API behavior retained for the frontend

- `/api/v1/auth/*` — register, login, current user, forgot password, reset password.
- `/api/contents` — list and retrieve published content.
- `/api/admin/content/upload` — admin-only content upload to private B2 and metadata storage in MongoDB.
- `/api/payments/*` — initialize/verify Paystack payments, list purchases, and authorized downloads.
- `/api/currency/*` — content price conversion.

The old experimental post routes, user-management test routes, avatar disk upload, and unused Google OAuth callback have been removed.
