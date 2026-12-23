# Beginner guide: how this project works

## 1. The big picture

Think of the frontend as the shop window and the backend as the locked office behind the shop.

- The frontend is the HTML, CSS, and browser JavaScript hosted on Cloudflare Pages.
- The backend is the Node.js/Express program hosted on Render.
- MongoDB stores users, content details, and purchase records.
- Backblaze B2 stores the actual uploaded files.
- Paystack collects payments.

The browser sends API requests to Render. It must never connect directly to MongoDB or use private Paystack/Backblaze credentials.

## 2. What happens when a request arrives?

1. A browser function calls `fetch("https://insight-library.onrender.com/api/...")`.
2. Express in `app.js` receives the request.
3. Middleware runs first. For a protected route, `auth.js` checks the Bearer token. An admin route also checks the user's role.
4. The matching route in `routes/` maps the URL to its handler or controller.
5. A controller in `controllers/` coordinates the request and response.
6. A service in `services/` performs the actual work, such as querying MongoDB or contacting Paystack/B2.
7. The response returns to the frontend as JSON or as a streamed file.
8. If an unexpected error occurs, Express passes it to `middleware/errorHandler.js`.

## 3. Authentication

**Registration:** the browser sends name, email, and password. `authRoutes.js` sends the request to `authController.js`. `authService.js` validates the input, hashes the password with bcrypt, and saves the user in MongoDB. The original password is never stored.

**Login:** the service finds the email and compares the entered password with the saved bcrypt hash. If they match, the backend signs a JWT. The browser stores that token and sends it on protected requests as `Authorization: Bearer TOKEN`.

**Protected route:** the `auth` middleware verifies the token signature and expiry before the controller runs. The route does not trust a user ID supplied in the request body; it uses the identity inside the verified token.

## 4. Uploading content to Backblaze B2

1. An administrator selects the main file, optional preview PDF, and optional cover image in `admin.html`.
2. `admin.js` places the form fields and files into `FormData` and sends them to `/api/admin/content/upload`.
3. The backend checks the JWT and admin role before accepting the upload.
4. Multer temporarily keeps the uploaded bytes in server memory. It does not save user files into a public folder.
5. The backend checks file count, file size, MIME type, and basic file signature.
6. `b2StorageService.js` sends the bytes to the private B2 bucket using a generated object key.
7. MongoDB stores the title, description, price, content type, and B2 object keys. The file itself stays in B2.

This separation matters: MongoDB is good for searchable information; B2 is designed to store large files.

## 5. Buying content with Paystack

1. The browser sends the content ID and selected currency to `/api/payments/initialize` with the user's JWT.
2. The backend finds the content and calculates the amount itself. It does not trust a price sent by the browser.
3. `paystackService.js` asks Paystack to initialize the transaction using the secret key stored on Render.
4. The backend saves a `pending` purchase in MongoDB with the Paystack reference, user, content, amount, and currency.
5. The frontend redirects the customer to Paystack's authorization URL.
6. Paystack returns the browser to `payment-success.html`. That page asks the backend to verify the reference.
7. The backend asks Paystack directly for the transaction result and checks the reference, successful status, exact amount, currency, customer email, and ownership of the pending purchase.
8. Only after all checks pass does MongoDB mark the purchase `successful`.

A success message or URL parameter from the browser alone never grants a download.

## 6. Downloading content

For paid content, the backend checks that the signed-in user has a successful purchase for that exact content. For free content, the backend checks that the content is marked `free`. It then retrieves the object from the private B2 bucket and streams the file through the Render API to the browser.

The browser never receives the B2 application key or a permanent public file URL.

## 7. How to study and run the project in Termux and SPCK

1. Keep the HTML/CSS/JS frontend files in your SPCK project.
2. Keep the backend folders (`config`, `controllers`, `middleware`, `models`, `routes`, `services`, `utils`) in your Termux Node project.
3. In Termux, run `npm ci` to install the exact dependency versions from `package-lock.json`.
4. Create `.env` from `.env.example` and enter your own development credentials. Never commit `.env`.
5. Run `npm run check` for JavaScript syntax checks and `npm test` for the included unit tests.
6. Run `npm run dev` to start the local API. The deployed Cloudflare Pages frontend still uses the Render URL unless you deliberately change its API base for local testing.

A useful learning order is: `server.js` → `app.js` → `routes/authRoutes.js` → `controllers/authController.js` → `services/authService.js` → `models/User.js`. Then follow the same request path for content upload and payment.
