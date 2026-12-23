export async function onRequest() {
  return new Response("User-agent: *\nAllow: /\nDisallow: /admin.html\nDisallow: /account.html\nDisallow: /purchases.html\nDisallow: /login.html\nDisallow: /register.html\nDisallow: /reset-password.html\nDisallow: /forgot-password.html\n\nSitemap: https://insight-library.pages.dev/sitemap.xml\n", { headers: { "Content-Type":"text/plain; charset=utf-8", "Cache-Control":"public, max-age=3600" } });
}
