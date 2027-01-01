"use strict";

const DEFAULT_TITLE = "ReadOn";
const DEFAULT_URL = "/";

function safeNotificationUrl(value) {
  try {
    const target = new URL(value || DEFAULT_URL, self.location.origin);
    return target.origin === self.location.origin
      ? target.href
      : new URL(DEFAULT_URL, self.location.origin).href;
  } catch {
    return new URL(DEFAULT_URL, self.location.origin).href;
  }
}

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", event => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { message: event.data ? event.data.text() : "" };
  }

  // Accept both ReadOn's direct payload and standard nested notification payloads.
  const notification = data.notification && typeof data.notification === "object"
    ? data.notification
    : data;
  const notificationData = data.data && typeof data.data === "object"
    ? data.data
    : {};
  const title = String(notification.title || data.title || DEFAULT_TITLE).slice(0, 150);
  const options = {
    body: String(
      notification.message ||
      notification.body ||
      data.message ||
      data.body ||
      "ReadOn-এ নতুন আপডেট এসেছে।"
    ).slice(0, 500),
    data: { url: safeNotificationUrl(notification.url || notificationData.url || data.url), type: String(notification.type || data.type || "general") },
    icon: "/Favicon.png",
    badge: "/Favicon.png",
    timestamp: data.timestamp && !Number.isNaN(new Date(data.timestamp).getTime()) ? new Date(data.timestamp).getTime() : Date.now(),
    silent: false,
    dir: "auto",
    // A fresh tag per push prevents Android from silently replacing an older notice.
    tag: String(
      notification.tag ||
      data.tag ||
      notification.id ||
      data.id ||
      ("readon-" + (data.timestamp || Date.now()))
    ).slice(0, 100),
    renotify: true,
    requireInteraction: (notification.type || data.type) === "chat_call",
    vibrate: (notification.type || data.type) === "chat_call" ? [500, 180, 500, 180, 700, 180, 700] : [180, 80, 180],
    actions: (notification.type || data.type) === "chat_call"
      ? [
          { action: "answer", title: "কল ধরুন" },
          { action: "dismiss", title: "বন্ধ করুন" }
        ]
      : [
          { action: "open", title: "ReadOn খুলুন" },
          { action: "dismiss", title: "বন্ধ করুন" }
        ]
    // No custom sound API exists for web notifications; Android/Chrome controls sound.
  };

  event.waitUntil((async () => {
    try {
      await self.registration.showNotification(title, options);
    } catch (error) {
      console.error("ReadOn notification display failed:", error);
    }
  })());
});

// Recreate and sync subscriptions when the browser rotates or expires one.
self.addEventListener("pushsubscriptionchange", event => {
  event.waitUntil((async () => {
    try {
      if (self.Notification.permission !== "granted") return;
      const keyResponse = await fetch("/api/push/public-key", { cache: "no-store" });
      const keyData = await keyResponse.json();
      if (!keyResponse.ok || !keyData.publicKey) throw new Error("Push public key unavailable.");
      const base64 = String(keyData.publicKey).replace(/-/g, "+").replace(/_/g, "/");
      const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
      const applicationServerKey = Uint8Array.from(atob(padded), char => char.charCodeAt(0));
      const subscription = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey
      });
      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || "Push subscription sync failed.");
    } catch (error) {
      console.error("ReadOn push subscription refresh failed:", error);
    }
  })());
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  if (event.action === "dismiss") return;

  const targetUrl = safeNotificationUrl(event.notification.data?.url);\n  // Answer opens Kotha directly; the active page then joins the still-live WebRTC offer.\n  if (event.action && event.action !== "answer" && event.action !== "open") return;

  event.waitUntil(
    self.clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then(async clients => {
      for (const client of clients) {
        if (new URL(client.url).origin === self.location.origin) {
          await client.navigate(targetUrl);
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
