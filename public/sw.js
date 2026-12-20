"use strict";

const DEFAULT_TITLE = "ReadOn";
const DEFAULT_URL = "/";

self.addEventListener("install", event => {
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", event => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {
      message: event.data ? event.data.text() : ""
    };
  }

  const title = data.title || DEFAULT_TITLE;

  const options = {
    body: data.message || data.body || "ReadOn-এ নতুন আপডেট এসেছে।",
    data: {
      url: data.url || DEFAULT_URL
    },
    tag: data.tag || undefined,
    renotify: false,
    requireInteraction: false
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

self.addEventListener("notificationclick", event => {
  event.notification.close();

  const target = new URL(
    event.notification.data?.url || DEFAULT_URL,
    self.location.origin
  );

  if (target.origin !== self.location.origin) {
    return;
  }

  event.waitUntil(
    self.clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then(clients => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin)) {
          return client.navigate(target.href).then(() => client.focus());
        }
      }

      return self.clients.openWindow(target.href);
    })
  );
});
