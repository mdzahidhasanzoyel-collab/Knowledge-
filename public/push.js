"use strict";

(() => {
  const FEED_URL = "/api/notifications?limit=30";
  const LAST_SEEN_KEY = "readon_notifications_last_seen";
  const POLL_INTERVAL = 45000;

  let notifications = [];
  let initializedSeen = false;
  let pollTimer = null;
  let knownNotificationIds = new Set();
  let notificationAudio = null;

  // Browsers require a user gesture before page audio can play.
  function unlockNotificationAudio() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    try {
      if (!notificationAudio) notificationAudio = new AudioContextClass();
      if (notificationAudio.state === "suspended") {
        notificationAudio.resume().catch(() => {});
      }
    } catch (error) {
      console.warn("ReadOn notification audio:", error);
    }
  }

  function playNotificationSound() {
    if (!notificationAudio || notificationAudio.state !== "running") return;

    try {
      const startAt = notificationAudio.currentTime;
      [880, 1175].forEach((frequency, index) => {
        const oscillator = notificationAudio.createOscillator();
        const gain = notificationAudio.createGain();
        const start = startAt + index * 0.16;

        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(frequency, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.075, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.13);

        oscillator.connect(gain);
        gain.connect(notificationAudio.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.14);
      });
    } catch (error) {
      console.warn("ReadOn notification sound could not play:", error);
    }
  }

  const styles = `
    #readonNotificationMount{position:relative;display:flex;align-items:center;gap:8px}
    .readon-bell{position:relative;width:40px;height:40px;display:grid;place-items:center;border:1px solid #d5e3d9;border-radius:11px;background:#fff;color:#16845b;cursor:pointer}
    .readon-bell:hover{background:#eaf7ef}
    .readon-bell svg{width:21px;height:21px;stroke:currentColor;fill:none;stroke-width:1.9}
    .readon-bell-count{position:absolute;top:-5px;right:-5px;min-width:17px;height:17px;padding:0 4px;display:none;place-items:center;border:2px solid #fff;border-radius:20px;background:#e5484d;color:#fff;font:700 10px/1 Arial}
    .readon-bell-count.show{display:grid}
    .readon-panel{position:absolute;top:calc(100% + 12px);right:0;width:min(370px,calc(100vw - 24px));max-height:min(520px,72vh);overflow:auto;overscroll-behavior:contain;z-index:100010;background:#fff;border:1px solid #d5e3d9;border-radius:16px;box-shadow:0 18px 48px rgba(16,23,19,.2);display:block;visibility:hidden;opacity:0;transform:translateY(8px) scale(.985);transform-origin:top right;pointer-events:none;color:#101713;transition:opacity .18s ease,transform .18s ease,visibility .18s}
    .readon-panel.open{visibility:visible;opacity:1;transform:translateY(0) scale(1);pointer-events:auto}
    .readon-panel-head{position:sticky;top:0;display:flex;align-items:center;justify-content:space-between;padding:14px 16px;background:#fff;border-bottom:1px solid #e5eee8;z-index:1}
    .readon-panel-head strong{font-size:16px}
    .readon-panel-refresh{border:0;background:transparent;color:#16845b;font:600 12px inherit;cursor:pointer}
    .readon-notice{display:block;padding:13px 16px;border-bottom:1px solid #edf2ee;color:#26372d;text-decoration:none}
    .readon-notice:hover{background:#f5faf6}
    .readon-notice-title{display:block;font-size:14px;font-weight:700;margin-bottom:4px}
    .readon-notice-message{display:block;font-size:13px;line-height:1.55;color:#64736a;overflow-wrap:anywhere}
    .readon-notice-time{display:block;margin-top:6px;font-size:11px;color:#8a968e}
    .readon-empty{padding:25px 16px;text-align:center;color:#7a877f;font-size:13px}
    .readon-enable{display:block;width:calc(100% - 28px);margin:12px 14px 14px;padding:11px;border:0;border-radius:9px;background:#16845b;color:#fff;font:600 13px inherit;cursor:pointer}
    .readon-enable:disabled{opacity:.65;cursor:wait}
    .readon-test{display:block;width:calc(100% - 28px);margin:0 14px 14px;padding:11px;border:1px solid #16845b;border-radius:9px;background:#eaf7ef;color:#0e6545;font:600 13px inherit;cursor:pointer}
    .readon-test:disabled{opacity:.6;cursor:wait}
    html[data-theme="dark"] .readon-test{background:#183526;color:#a8edc3;border-color:#3e8a5f}
    .readon-permission-help{padding:0 15px 14px;color:#8a5b13;font-size:12px;line-height:1.5}
    @media(max-width:600px){.readon-panel{position:fixed;top:74px;left:12px;right:12px;width:auto;max-height:calc(100dvh - 92px);border-radius:18px;transform-origin:top center}.readon-bell{width:38px;height:38px}.readon-panel-head{padding:16px}.readon-notice{padding:15px 16px}.readon-enable{min-height:44px}} 
    html[data-theme="dark"] .readon-bell{background:#14231a;color:#8ce2b4;border-color:#385744}
    html[data-theme="dark"] .readon-bell-count{border-color:#0d1711}
    html[data-theme="dark"] .readon-panel{background:#14231a;color:#edf5ef;border-color:#345441;box-shadow:0 18px 48px rgba(0,0,0,.45)}
    html[data-theme="dark"] .readon-panel-head{background:#14231a;border-color:#294536;color:#edf5ef}
    html[data-theme="dark"] .readon-notice{color:#edf5ef;border-color:#294536}
    html[data-theme="dark"] .readon-notice:hover{background:#1a3023}
    html[data-theme="dark"] .readon-notice-message{color:#b7c7bc}
    html[data-theme="dark"] .readon-notice-time{color:#8da395}
    html[data-theme="dark"] .readon-empty{color:#a8b8ad}
    .readon-bell:focus-visible,.readon-panel button:focus-visible,.readon-notice:focus-visible{outline:2px solid #16845b;outline-offset:3px}
    @media(prefers-reduced-motion:reduce){.readon-panel{transition:none}}
  `;

  function addStyles() {
    if (document.getElementById("readonNotificationStyles")) return;
    const style = document.createElement("style");
    style.id = "readonNotificationStyles";
    style.textContent = styles;
    document.head.appendChild(style);
  }

  function safeInternalUrl(value) {
    try {
      const url = new URL(value || "/", location.origin);
      return url.origin === location.origin ? url.pathname + url.search + url.hash : "/";
    } catch {
      return "/";
    }
  }

  function timeLabel(value) {
    if (!value) return "";
    const date = new Date(value.includes?.("T") ? value : value.replace(" ", "T") + "Z");
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(document.documentElement.lang === "en" ? "en-US" : "bn-BD", {
      dateStyle: "medium", timeStyle: "short"
    }).format(date);
  }

  function getLastSeen() {
    return localStorage.getItem(LAST_SEEN_KEY) || "";
  }

  function setLastSeen(value) {
    if (value) localStorage.setItem(LAST_SEEN_KEY, value);
  }

  function updateCount() {
    const count = document.querySelector(".readon-bell-count");
    if (!count) return;
    const lastSeen = getLastSeen();
    const unread = initializedSeen
      ? notifications.filter(item => item.created_at && item.created_at > lastSeen).length
      : 0;
    count.textContent = unread > 99 ? "99+" : String(unread);
    count.classList.toggle("show", unread > 0);
  }

  function renderList() {
    const list = document.querySelector(".readon-panel-list");
    if (!list) return;
    list.replaceChildren();

    if (!notifications.length) {
      const empty = document.createElement("div");
      empty.className = "readon-empty";
      empty.textContent = document.documentElement.lang === "en" ? "No notifications yet." : "এখনো কোনো নোটিফিকেশন নেই।";
      list.appendChild(empty);
      return;
    }

    notifications.forEach(item => {
      const link = document.createElement("a");
      link.className = "readon-notice";
      link.href = safeInternalUrl(item.url);

      const title = document.createElement("span");
      title.className = "readon-notice-title";
      title.textContent = item.title || "ReadOn";

      const message = document.createElement("span");
      message.className = "readon-notice-message";
      message.textContent = item.message || "";

      const time = document.createElement("span");
      time.className = "readon-notice-time";
      time.textContent = timeLabel(item.created_at);

      link.append(title, message, time);
      list.appendChild(link);
    });
  }

  async function loadNotifications() {
    if (document.hidden) return;
    try {
      const response = await fetch(FEED_URL, {
        cache: "no-store",
        headers: { "Accept": "application/json" }
      });
      if (!response.ok) throw new Error("Notification feed unavailable");
      const result = await response.json();
      if (!result.ok || !Array.isArray(result.notifications)) {
        throw new Error(result.error || "Invalid notification response");
      }

      notifications = result.notifications;
      const newest = notifications[0]?.created_at || "";
      const currentIds = new Set(
        notifications.filter(item => item.id).map(item => String(item.id))
      );

      // Ignore existing items on first load; play only for newly received notifications.
      if (!initializedSeen) {
        if (!getLastSeen()) setLastSeen(newest);
        initializedSeen = true;
      } else if ([...currentIds].some(id => !knownNotificationIds.has(id))) {
        playNotificationSound();
        if (typeof navigator.vibrate === "function") {
          navigator.vibrate([180, 80, 180]);
        }
      }

      knownNotificationIds = currentIds;
      updateCount();
      renderList();
    } catch (error) {
      console.warn("ReadOn notification feed:", error);
    }
  }

  function markRead() {
    if (notifications[0]?.created_at) setLastSeen(notifications[0].created_at);
    updateCount();
  }

  function decodeKey(value) {
    const base64 = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
    return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
  }

  async function subscribeToPush(button) {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      throw new Error("এই Browser-এ Push Notification সমর্থিত নয়।");
    }

    button.disabled = true;
    button.textContent = "অপেক্ষা করুন...";

    let permission = Notification.permission;
    if (permission === "default") permission = await Notification.requestPermission();
    if (permission !== "granted") {
      throw new Error(permission === "denied"
        ? "Browser Settings থেকে ReadOn-এর Notification Allow করুন।"
        : "Notification অনুমতি দেওয়া হয়নি।");
    }

    await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
    const registration = await navigator.serviceWorker.ready;
    if (!registration.active) throw new Error("Service Worker সক্রিয় হয়নি। Chrome-এ পেজটি reload করে আবার চেষ্টা করুন।");

    const keyResponse = await fetch("/api/push/public-key", { cache: "no-store" });
    const keyData = await keyResponse.json();
    if (!keyResponse.ok || !keyData.publicKey) {
      throw new Error(keyData.error || "Push configuration পাওয়া যায়নি।");
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeKey(keyData.publicKey)
      });
    }

    const response = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(subscription)
    });
    const result = await response.json();
    if (!response.ok || !result.ok) {
      throw new Error(result.error || "Subscription সংরক্ষণ হয়নি।");
    }

    // Ask the server to send a real Web Push test; local page notifications
    // cannot prove that notifications work after the website is closed.
    const testResponse = await fetch("/api/push/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint })
    });
    const testResult = await testResponse.json().catch(() => ({}));
    if (!testResponse.ok || !testResult.ok) {
      throw new Error(testResult.error || "Server থেকে Test Push পাঠানো যায়নি।");
    }
    button.textContent = "✓ সার্ভার টেস্ট Push পাঠিয়েছে";
    const panel = button.closest(".readon-panel");
    showPushHelp(panel, testResult.message || "টেস্ট নোটিফিকেশন পাঠানো হয়েছে।");
    addTestButton(panel, subscription.endpoint);
    setTimeout(() => {
      if (button.isConnected) button.remove();
    }, 1800);
  }

  async function syncExistingSubscription() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) ||
        !("Notification" in window) || Notification.permission !== "granted") return;
    try {
      await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();

      // Permission is already granted, so safely restore a missing subscription
      // without showing another permission prompt.
      if (!subscription) {
        const keyResponse = await fetch("/api/push/public-key", { cache: "no-store" });
        const keyData = await keyResponse.json().catch(() => ({}));
        if (!keyResponse.ok || !keyData.publicKey) {
          throw new Error(keyData.error || "Push public key unavailable.");
        }
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeKey(keyData.publicKey)
        });
      }

      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || "Subscription sync failed.");
    } catch (error) {
      console.warn("ReadOn push sync:", error);
    }
  }

  function buildBell() {
    const mount = document.getElementById("readonNotificationMount") ||
      document.querySelector(".head-actions");
    if (!mount || document.getElementById("readonNotificationBell")) return;

    if (!mount.id) mount.id = "readonNotificationMount";

    const bell = document.createElement("button");
    bell.type = "button";
    bell.id = "readonNotificationBell";
    bell.className = "readon-bell";
    bell.setAttribute("aria-label", document.documentElement.lang === "en" ? "Notifications" : "নোটিফিকেশন");
    bell.setAttribute("aria-expanded", "false");
    bell.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path></svg><span class="readon-bell-count"></span>';

    const panel = document.createElement("section");
    panel.className = "readon-panel";
    panel.id = "readonNotificationPanel";
    panel.setAttribute("aria-label", document.documentElement.lang === "en" ? "Notification list" : "নোটিফিকেশন তালিকা");
    panel.innerHTML = `<div class="readon-panel-head"><strong>${document.documentElement.lang === "en" ? "Notifications" : "নোটিফিকেশন"}</strong><button type="button" class="readon-panel-refresh">${document.documentElement.lang === "en" ? "Refresh" : "রিফ্রেশ"}</button></div><div class="readon-panel-list"></div>`;

    mount.append(bell, panel);

    bell.addEventListener("click", async () => {
      const open = !panel.classList.contains("open");
      panel.classList.toggle("open", open);
      bell.setAttribute("aria-expanded", String(open));
      if (open) {
        await loadNotifications();
        markRead();
        await refreshPushSetup(panel);
      }
    });

    panel.querySelector(".readon-panel-refresh").addEventListener("click", loadNotifications);

    document.addEventListener("click", event => {
      if (!mount.contains(event.target)) {
        panel.classList.remove("open");
        bell.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        panel.classList.remove("open");
        bell.setAttribute("aria-expanded", "false");
      }
    });
  }

  async function refreshPushSetup(panel) {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      showPushHelp(panel, "এই Browser-এ Push Notification সমর্থিত নয়। Chrome বা সমর্থিত Browser ব্যবহার করুন।");
      return;
    }

    if (Notification.permission === "denied") {
      showPushHelp(panel, "Browser-এর Site Settings থেকে readon.zoyelogy.net-এর Notifications Allow করে পেজটি আবার খুলুন।");
      return;
    }

    try {
      const registration = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
      await navigator.serviceWorker.ready;
      await registration.update().catch(() => {});
      const subscription = await registration.pushManager.getSubscription();

      if (!subscription) {
        addEnableButton(panel);
        return;
      }

      const button = panel.querySelector(".readon-enable");
      if (button) button.remove();

      // Re-save an existing subscription so the server can deliver to this device.
      const syncResponse = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription)
      });
      const syncResult = await syncResponse.json().catch(() => ({}));
      if (!syncResponse.ok || !syncResult.ok) throw new Error(syncResult.error || "Subscription sync failed.");
      showPushHelp(panel, "ReadOn ব্যাকগ্রাউন্ড Push-এর জন্য এই ডিভাইসে যুক্ত আছে। টেস্ট করে ফোনের Display, Sound ও Vibration যাচাই করুন।");
      addTestButton(panel, subscription.endpoint);
    } catch (error) {
      console.warn("ReadOn push setup check:", error);
      showPushHelp(panel, "Push সেটআপে সমস্যা: " + (error.message || "অজানা সমস্যা") + "। আবার নোটিফিকেশন চালু করুন।");
      addEnableButton(panel);
    }
  }

  function addTestButton(panel, endpoint) {
    if (!panel || !endpoint || panel.querySelector(".readon-test")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "readon-test";
    button.textContent = document.documentElement.lang === "en"
      ? "Send test notification"
      : "টেস্ট নোটিফিকেশন পাঠান";
    button.addEventListener("click", async () => {
      button.disabled = true;
      button.textContent = document.documentElement.lang === "en" ? "Sending..." : "পাঠানো হচ্ছে...";
      try {
        const response = await fetch("/api/push/test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.ok) throw new Error(result.error || "Test push failed.");
        showPushHelp(panel, "সার্ভার টেস্ট Push পাঠিয়েছে। ফোনে না এলে Chrome-এর Site notification channel, Sound ও Vibration সেটিংস পরীক্ষা করুন।");
        button.textContent = document.documentElement.lang === "en" ? "Test sent" : "টেস্ট পাঠানো হয়েছে";
      } catch (error) {
        showPushHelp(panel, "টেস্ট পাঠানো যায়নি: " + (error.message || "অজানা সমস্যা"));
        button.disabled = false;
        button.textContent = document.documentElement.lang === "en" ? "Try test again" : "আবার টেস্ট করুন";
      }
    });
    panel.appendChild(button);
  }

  function showPushHelp(panel, message) {
    let help = panel.querySelector(".readon-permission-help");
    if (!help) {
      help = document.createElement("p");
      help.className = "readon-permission-help";
      panel.appendChild(help);
    }
    help.textContent = message;
  }

  function addEnableButton(panel) {
    if (panel.querySelector(".readon-enable")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "readon-enable";
    button.textContent = document.documentElement.lang === "en" ? "Enable notifications" : "নোটিফিকেশন চালু করুন";
    button.addEventListener("click", async () => {
      try {
        await subscribeToPush(button);
      } catch (error) {
        button.disabled = false;
        button.textContent = document.documentElement.lang === "en" ? "Try again" : "আবার চেষ্টা করুন";
        alert(error.message || "নোটিফিকেশন চালু করা যায়নি।");
      }
    });
    panel.appendChild(button);
  }

  function init() {
    addStyles();
    buildBell();
    document.addEventListener("pointerdown", unlockNotificationAudio, { once: true });
    document.addEventListener("keydown", unlockNotificationAudio, { once: true });
    loadNotifications();
    syncExistingSubscription();
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(loadNotifications, POLL_INTERVAL);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) loadNotifications();
    });
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
        .then(registration => registration.update().catch(() => {}))
        .catch(console.error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
