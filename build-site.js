import fs from "node:fs/promises";
import path from "node:path";

// Whitelist browser files. Never copy backend source, .env files, tests or docs into the public site.
const files = [
  "index.html", "about.html", "contact.html", "content.html", "copyright.html", "refund-policy.html",
  "Disclaimer.html", "privacy.html", "terms.html", "login.html", "register.html",
  "forgot-password.html", "reset-password.html", "account.html", "purchases.html",
  "payment-success.html", "publication.html", "articles.html", "admin.html",
  "account.js", "admin.js", "admin-pro.js", "content.js", "editorial-home.js", "articles.js",
  "payment-success.js", "purchases.js", "publication.js", "script.js",
  "index.css", "professional.css", "insight-library-icon.svg", "insight-library-logo.svg",
  "logo.jpg", "search-icon.png", "text background.jpg",
  "manifest.webmanifest", "service-worker.js", "pwa.js",
  "push-notifications.js", "offline.html",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-512-maskable.png",
"google2d55a1f5fa976ee3.html",
"googlec5e53d4c5fab81c6.html"
];
const output = path.resolve("dist");
await fs.rm(output, { recursive: true, force: true });
await fs.mkdir(output, { recursive: true });
const verificationFiles = (await fs.readdir(".")).filter(
  name => /^[a-f0-9]{32}\.txt$/i.test(name)
);

let copied = 0;

for (const file of [...files, ...verificationFiles]) {
  try {
    const destination = path.join(output, file);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.copyFile(path.resolve(file), destination);
    copied++;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}


const routes = {
  version: 1,
  include: [
    "/content.html",
    "/articles/*",
    "/robots.txt",
    "/sitemap.xml"
  ],
  exclude: []
};

await fs.writeFile(
  path.join(output, "_routes.json"),
  JSON.stringify(routes, null, 2) + "\n"
);
console.log("Cloudflare Pages route configuration created.");

console.log(`Prepared Cloudflare Pages site in ${output} (${copied} files copied).`);
