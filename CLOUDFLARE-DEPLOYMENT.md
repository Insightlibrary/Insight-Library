# Deploy Insight-Library frontend to Cloudflare Pages (free tier)

This repository now contains a Cloudflare Pages Functions layer for server-rendered public article pages, `sitemap.xml`, and `robots.txt`. The Pages build copies only whitelisted browser files into `dist`; it deliberately does not publish backend source, `.env` files, tests, or documentation.

## Create the Pages project

1. Push this project to its GitHub repository. Keep `.env` out of Git.
2. In Cloudflare Dashboard, open **Workers & Pages → Create → Pages → Connect to Git**.
3. Select the Insight-Library repository.
4. Use these build settings:
   - Framework preset: **None**
   - Build command: `npm run build:site`
   - Build output directory: `dist`
   - Root directory: `/`
5. Deploy. Cloudflare should detect the root `functions/` directory and deploy its Pages Functions.
6. The initial project address should be `https://insight-library.pages.dev` if that project name is available. If Cloudflare assigns a different name, use the actual address in the environment variables below.

## Update Render environment variables after deployment

Set these values in the existing Render API service, replacing the sample domain with the exact Cloudflare Pages URL:

- `FRONTEND_URL=https://insight-library.pages.dev`
- `ALLOWED_ORIGINS=https://insight-library.pages.dev,https://insightlibrary.github.io`
- `PAYSTACK_CALLBACK_URL=https://insight-library.pages.dev/payment-success.html`

Keep your existing `MONGO_URI`, `JWT_SECRET`, Paystack, Backblaze B2 and Google OAuth values. Do not put any of those secrets in frontend files or GitHub.

## Article URLs and SEO

Published articles are served at `/articles/<slug>/` by `functions/articles/[slug].js`. The function fetches only the public editorial read endpoint and returns HTML with canonical, Open Graph, Twitter and Article/BlogPosting JSON-LD metadata. `/sitemap.xml` lists published editorial URLs; `/robots.txt` points crawlers to that sitemap.

After deployment, test:

- `https://YOUR-PAGES-DOMAIN/articles/a-real-published-slug/`
- `https://YOUR-PAGES-DOMAIN/sitemap.xml`
- `https://YOUR-PAGES-DOMAIN/robots.txt`
- Homepage search for both a known resource and a known article title.

Submit the sitemap to Google Search Console and Bing Webmaster Tools after the domain is live. Search indexing is not instant or guaranteed.

## Free-tier note

Cloudflare Pages includes a free tier, subject to its current build, file-count, request and other platform limits. Render, MongoDB Atlas and Backblaze B2 free tiers also have limits and may sleep, throttle or charge when usage exceeds allowances. This setup avoids a required paid custom domain or paid static-hosting plan at the beginning; it does not guarantee every third-party service will remain free under all usage.


## Features still requiring a separate implementation pass

Browser push notifications are not enabled in this package yet. They need a VAPID key pair, a subscription collection, a push delivery dependency/service, service-worker subscription handling, unsubscribe controls, and admin publish-event integration. Do not advertise push subscriptions until those pieces are installed and tested on real target browsers. Phoenix Browser compatibility must be tested on the actual version/device; standards support cannot be assumed.
