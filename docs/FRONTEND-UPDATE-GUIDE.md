# Insight Library – Frontend and product-page update

This guide explains the website changes in beginner-friendly language.

## 1. Where to add social media links

Open `contact.html` in SPCK. Find the heading **Connect with us**. Each social network has a placeholder link. Replace the `href="#"` value with your real public profile URL. For example:

```html
<a href="https://www.instagram.com/YOUR_HANDLE/">Instagram profile</a>
```

Use the official URL for each profile. The contact page currently includes Instagram, Facebook, X, YouTube, TikTok and LinkedIn. The homepage footer also links visitors to the Contact page.

## 2. How to publish a resource

Open `admin.html` while signed in as an administrator:

1. Enter the resource title.
2. Write a clear description explaining what the customer receives.
3. Choose **Free** or **Paid**. Free resources are stored with a zero price. Paid resources require a valid price and currency.
4. Choose the main downloadable file. This is the actual file delivered after the user is entitled to download it.
5. If you want visitors to inspect a sample, enable the preview option and upload a separate PDF containing only the pages you are willing to show publicly.
6. Add a JPG, PNG or WebP cover image if available.
7. Submit the form and wait for the server confirmation.

The main file is not made public by the preview feature. The preview must be a separate file and the preview checkbox must be enabled.

## 3. How the homepage card is built

The homepage uses `script.js` to request the published resource list from the Render API. The backend responds with safe listing information:

- `_id`: unique database ID used to open the resource page.
- `title` and `description`: the text shown on the card.
- `contentType`: `free` or `paid`.
- `price` and `priceCurrency`: the original price information.
- `fileName`, `fileType` and `fileSizeBytes`: format and size of the main download.
- `coverImageUrl`: a controlled API URL for the cover image, when one exists.
- `previewEnabled`, `previewPages` and `previewFileUrl`: preview information when a preview is enabled.

`script.js` builds the cards from these values. It escapes text before inserting it into HTML so a title or description cannot be treated as executable markup. It also attaches click handlers for Buy, Download and Free Download actions.

## 4. How private cover and preview files work

Files are stored in a private Backblaze B2 bucket. The browser never receives the private B2 object key for the main download.

The API has two public display routes:

- `GET /api/contents/:id/cover` streams the cover image for that published resource.
- `GET /api/contents/:id/preview` streams the PDF only when the resource has an enabled preview.

The main file remains behind the existing payment/download routes. Those routes must continue to check the user's entitlement before sending a paid file. Do not change them to public file URLs.

## 5. Legal and account pages

- `privacy.html`: explains account data, payments, file storage, service providers and privacy requests.
- `terms.html`: explains accounts, purchases, downloads, permitted use and service limitations.
- `Disclaimer.html`: explains the limits of general information and third-party resources.
- `copyright.html`: explains intellectual-property ownership, customer licence and infringement reporting.
- `login.html`, `register.html`, `forgot-password.html` and `reset-password.html`: have a consistent design while preserving the original form IDs and API requests.
- `payment-success.html`: displays the verification state and download action. The server still verifies the Paystack reference; the page does not decide whether a payment succeeded.

The legal pages are general templates, not legal advice. Review them against your actual business practices and applicable law before publishing.

## 6. Local checks in Termux

From the extracted project folder:

```bash
npm ci
npm run check
npm test
npm start
```

Then open the deployed public website and test registration, login, password reset, a free download, a paid test-mode checkout, preview viewing, and the purchased download. Use a test resource and Paystack test credentials before any live transaction.

## 7. Important deployment note

The frontend calls `https://insight-library.onrender.com` for API requests and file previews. The browser should not connect directly to MongoDB, Backblaze credentials, or Paystack secret keys. Keep all those secrets in Render environment variables, never in HTML or JavaScript files.
