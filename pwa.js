// Register the service worker and expose a clear, user-initiated install action.
(() => {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => navigator.serviceWorker.register("/service-worker.js", { updateViaCache: "none" }).catch((error) => console.warn("PWA service worker registration failed:", error)));

  let installPrompt = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
    let button = document.getElementById("installInsightLibrary");
    if (!button) {
      button = document.createElement("button");
      button.id = "installInsightLibrary";
      button.type = "button";
      button.textContent = "Install Insight Library";
      button.setAttribute("aria-label", "Install Insight Library app");
      button.style.cssText = "position:fixed;right:16px;bottom:18px;z-index:9999;border:0;border-radius:999px;padding:13px 18px;background:#142b4c;color:#fff;font-weight:800;box-shadow:0 8px 24px #142b4c35;cursor:pointer";
      document.body.append(button);
    }
    button.hidden = false;
    button.addEventListener("click", async () => {
      if (!installPrompt) return;
      installPrompt.prompt();
      await installPrompt.userChoice;
      installPrompt = null;
      button.remove();
    }, { once: true });
  });
  window.addEventListener("appinstalled", () => document.getElementById("installInsightLibrary")?.remove());
})();
