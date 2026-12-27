import fs from "node:fs/promises";
import path from "node:path";

// Whitelist browser files. Never copy backend source, .env files, tests or docs into the public site.
const files = [
  "index.html", "about.html", "contact.html", "content.html", "copyright.html",
  "Disclaimer.html", "privacy.html", "terms.html", "login.html", "register.html",
  "forgot-password.html", "reset-password.html", "account.html", "purchases.html",
  "payment-success.html", "publication.html", "articles.html", "admin.html",
  "account.js", "admin.js", "admin-pro.js", "content.js", "editorial-home.js", "articles.js",
  "payment-success.js", "purchases.js", "publication.js", "script.js",
  "index.css", "professional.css", "insight-library-icon.svg", "insight-library-logo.svg",
  "logo.jpg", "search-icon.png", "text background.jpg",
"google2d55a1f5fa976ee3.html",
"googlec5e53d4c5fab81c6.html"
];
const output = path.resolve("dist");
await fs.rm(output, { recursive: true, force: true });
await fs.mkdir(output, { recursive: true });
const verificationFiles = (await fs.readdir(".")).filter(
  name => /^[a-f0-9]{32}\.txt$/i.test(name)
);

for (const file of [...files, ...verificationFiles]) {
  try { await fs.copyFile(path.resolve(file), path.join(output, file)); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
}
console.log(`Prepared Cloudflare Pages site in ${output} (${files.length} whitelisted paths checked).`);
