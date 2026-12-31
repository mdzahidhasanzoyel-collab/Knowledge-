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

  const title = String(data.title || DEFAULT_TITLE).slice(0, 150);
  const options = {
    body: String(data.message || data.body || "ReadOn-এ নতুন আপডেট এসেছে।").slice(0, 500),
    data: { url: safeNotificationUrl(data.url) },
    icon: "/favicon.png",
    badge: "/favicon.png",
    timestamp: data.timestamp && !Number.isNaN(new Date(data.timestamp).getTime()) ? new Date(data.timestamp).getTime() : Date.now(),
    silent: false,
    dir: "auto",
    // A fresh tag per push prevents Android from silently replacing an older notice.
    tag: String(data.tag || data.id || ("readon-" + (data.timestamp || Date.now()))).slice(0, 100),
    renotify: true,
    requireInteraction: true,
    vibrate: [180, 80, 180]
    // No "silent" or custom sound: the device/browser default notification sound applies.
  };

  event.waitUntil((async () => {
    try {
      await self.registration.showNotification(title, options);
    } catch (error) {
      console.error("ReadOn notification display failed:", error);
    }
  })());
});

self.addEventListener("notificationclick", event => {
  event.notification.close();

  const targetUrl = safeNotificationUrl(event.notification.data?.url);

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
