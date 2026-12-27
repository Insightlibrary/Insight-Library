// Optional browser push notifications.
// Permission is requested only after a visitor taps Subscribe.
(() => {
  const API = "https://insight-library.onrender.com/api/push";

  const supported =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  if (!supported || document.getElementById("insightPushControl")) return;

  const button = document.createElement("button");
  button.id = "insightPushControl";
  button.type = "button";
  button.textContent = "Checking notification settings…";
  button.disabled = true;
  button.setAttribute(
    "aria-label",
    "Manage new Insight Library article notifications"
  );

  button.style.cssText =
    "position:fixed;left:16px;bottom:18px;z-index:9998;border:1px solid #cbd5e1;border-radius:999px;padding:12px 16px;background:#fff;color:#142b4c;font-weight:750;box-shadow:0 8px 24px #142b4c18;cursor:pointer;max-width:calc(100vw - 32px)";

  document.body.append(button);

  let activeSubscription = null;
  let subscriptionCheckComplete = false;

  const base64ToBytes = (value) => {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(
      normalized.length + ((4 - normalized.length % 4) % 4),
      "="
    );

    return Uint8Array.from(
      atob(padded),
      (character) => character.charCodeAt(0)
    );
  };

  const updateButton = () => {
    button.textContent = activeSubscription
      ? "Turn off article notifications"
      : "Get new article notifications";
  };

  // Check existing subscription before allowing interaction.
  const subscriptionReady = navigator.serviceWorker.ready
    .then(async (registration) => {
      activeSubscription = await registration.pushManager.getSubscription();

      updateButton();
      subscriptionCheckComplete = true;
      button.disabled = false;

      return registration;
    })
    .catch((error) => {
      console.warn(
        "Could not initialize notification settings:",
        error
      );

      button.textContent = "Notifications unavailable";
      button.disabled = true;

      return null;
    });

  button.addEventListener("click", async () => {
    if (!subscriptionCheckComplete || button.disabled) return;

    button.disabled = true;

    const originalText = button.textContent;

    try {
      const registration = await subscriptionReady;

      // Unsubscribe an existing browser subscription.
      if (activeSubscription) {
        const response = await fetch(`${API}/unsubscribe`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            endpoint: activeSubscription.endpoint
          })
        });

        if (!response.ok) {
          throw new Error(
            "Could not remove the notification subscription."
          );
        }

        const removed = await activeSubscription.unsubscribe();

        if (!removed) {
          throw new Error(
            "The browser could not remove the notification subscription."
          );
        }

        activeSubscription = null;
        updateButton();
        return;
      }

      // Obtain the public VAPID key.
      const keyResponse = await fetch(`${API}/public-key`);

      if (!keyResponse.ok) {
        throw new Error(
          "Notifications are not configured yet. The website will continue working normally."
        );
      }

      const { publicKey } = await keyResponse.json();

      if (!publicKey) {
        throw new Error("Notifications are not configured yet.");
      }

      // Ask for permission only after an explicit visitor click.
      const permission = await Notification.requestPermission();

      if (permission !== "granted") {
        throw new Error("Notification permission was not granted.");
      }

      activeSubscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64ToBytes(publicKey)
      });

      try {
        const response = await fetch(`${API}/subscribe`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subscription: activeSubscription.toJSON()
          })
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));

          throw new Error(
            errorData.message ||
            "Could not save notification subscription."
          );
        }
      } catch (error) {
        await activeSubscription.unsubscribe().catch(() => false);
        activeSubscription = null;
        throw error;
      }

      updateButton();

    } catch (error) {
      button.textContent = originalText;

      alert(
        error.message ||
        "Could not update notification settings."
      );

    } finally {
      button.disabled = false;
    }
  });
})();
