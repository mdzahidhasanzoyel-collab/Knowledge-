"use strict";

(() => {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    return;
  }

  function decodeKey(value) {
    const padding = "=".repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding)
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const raw = atob(base64);

    return Uint8Array.from(raw, char => char.charCodeAt(0));
  }

  function createButton() {
    if (document.getElementById("readonPushButton")) return;

    const button = document.createElement("button");
    button.id = "readonPushButton";
    button.type = "button";
    button.textContent = "🔔 নোটিফিকেশন চালু করুন";

    Object.assign(button.style, {
      position: "fixed",
      right: "15px",
      bottom: "15px",
      zIndex: "99999",
      border: "0",
      borderRadius: "30px",
      padding: "12px 17px",
      background: "#16845b",
      color: "#fff",
      fontSize: "14px",
      fontWeight: "600",
      boxShadow: "0 4px 15px rgba(0,0,0,.2)",
      cursor: "pointer"
    });

    button.addEventListener("click", subscribe);

    document.body.appendChild(button);
  }

  async function subscribe() {
    const button = document.getElementById("readonPushButton");

    try {
      button.disabled = true;
      button.textContent = "অপেক্ষা করুন...";

      const permission = await Notification.requestPermission();

      if (permission !== "granted") {
        throw new Error("নোটিফিকেশন অনুমতি দেওয়া হয়নি।");
      }

      const registration = await navigator.serviceWorker.register("/sw.js");

      await navigator.serviceWorker.ready;

      const keyResponse = await fetch("/api/push/public-key", {
        cache: "no-store"
      });

      if (!keyResponse.ok) {
        throw new Error("Push configuration পাওয়া যায়নি।");
      }

      const keyData = await keyResponse.json();

      if (!keyData.publicKey) {
        throw new Error("Push Public Key পাওয়া যায়নি।");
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
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(subscription)
      });

      const result = await response.json();

      if (!response.ok || !result.ok) {
        throw new Error(result.error || "Subscription সংরক্ষণ হয়নি।");
      }

      button.textContent = "✓ নোটিফিকেশন চালু হয়েছে";
      button.disabled = true;

    } catch (error) {
      console.error("ReadOn Push Error:", error);

      button.disabled = false;
      button.textContent = "🔔 আবার চেষ্টা করুন";

      alert(error.message || "নোটিফিকেশন চালু করা যায়নি।");
    }
  }

  window.addEventListener("load", () => {
    createButton();
    navigator.serviceWorker.register("/sw.js").catch(console.error);
  });
})();
