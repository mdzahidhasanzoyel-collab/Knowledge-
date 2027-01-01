"use strict";

/*
=========================================
READON — EXTENDED BACKEND
Push Notifications + User Management
=========================================

Required Worker variables:
VAPID_PUBLIC_KEY
VAPID_PRIVATE_KEY (Secret)
VAPID_SUBJECT

Imported by index.js:
import { handleExtendedApi, createNotification } from "./index2.js";
*/

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });

const encoder = new TextEncoder();

const randomId = () => crypto.randomUUID();

function base64url(bytes) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64url(value) {
  const base64 = String(value || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
  const binary = atob(padded);

  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function concatBytes(...arrays) {
  const length = arrays.reduce((sum, item) => sum + item.length, 0);
  const result = new Uint8Array(length);

  let offset = 0;

  for (const item of arrays) {
    result.set(item, offset);
    offset += item.length;
  }

  return result;
}

function isMainAdmin(user, env) {
  const mainEmail = String(env.ADMIN_EMAIL || "").trim().toLowerCase();

  return Boolean(
    user &&
    mainEmail &&
    String(user.email || "").trim().toLowerCase() === mainEmail
  );
}

function getCookie(req, name) {
  const raw = req.headers.get("Cookie") || "";

  const item = raw.split(";")
    .map(value => value.trim())
    .find(value => value.startsWith(name + "="));

  return item ? item.slice(name.length + 1) : "";
}

async function digest(value) {
  const result = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(value)
  );

  return [...new Uint8Array(result)]
    .map(value => value.toString(16).padStart(2, "0"))
    .join("");
}

async function getLoggedInUser(req, env) {
  const token = getCookie(req, "knowledge_session");

  if (!token) return null;

  return env.DB.prepare(`
    SELECT
      users.id,
      users.email,
      users.role,
      users.is_active
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ?
      AND sessions.expires_at > ?
      AND users.is_active = 1
  `).bind(
    await digest(token),
    Date.now()
  ).first();
}

function getVapidConfigStatus(env) {
  return {
    hasPublicKey: Boolean(String(env?.VAPID_PUBLIC_KEY || "").trim()),
    hasPrivateKey: Boolean(String(env?.VAPID_PRIVATE_KEY || "").trim()),
    hasSubject: Boolean(String(env?.VAPID_SUBJECT || "").trim())
  };
}

function getVapidConfig(env) {
  const publicKey = String(env.VAPID_PUBLIC_KEY || "").trim();
  const privateKey = String(env.VAPID_PRIVATE_KEY || "").trim();
  const subject = String(env.VAPID_SUBJECT || "").trim();

  if (!publicKey || !privateKey || !subject) {
    throw new Error("VAPID configuration is incomplete.");
  }

  if (!subject.startsWith("mailto:") && !subject.startsWith("https://")) {
    throw new Error("VAPID_SUBJECT must be a mailto: or https:// URL.");
  }

  return { publicKey, privateKey, subject };
}

async function importVapidPrivateKey(value) {
  const der = fromBase64url(value);

  return crypto.subtle.importKey(
    "pkcs8",
    der,
    {
      name: "ECDSA",
      namedCurve: "P-256"
    },
    false,
    ["sign"]
  );
}

async function createVapidAuthorization(endpoint, env) {
  const config = getVapidConfig(env);
  const url = new URL(endpoint);

  const audience = `${url.protocol}//${url.host}`;
  const expiration = Math.floor(Date.now() / 1000) + 12 * 60 * 60;

  const header = {
    typ: "JWT",
    alg: "ES256"
  };

  const payload = {
    aud: audience,
    exp: expiration,
    sub: config.subject
  };

  const unsigned =
    base64url(encoder.encode(JSON.stringify(header))) +
    "." +
    base64url(encoder.encode(JSON.stringify(payload)));

  const privateKey = await importVapidPrivateKey(config.privateKey);

  const signature = await crypto.subtle.sign(
    {
      name: "ECDSA",
      hash: "SHA-256"
    },
    privateKey,
    encoder.encode(unsigned)
  );

  const jwt = unsigned + "." + base64url(new Uint8Array(signature));

  return `vapid t=${jwt}, k=${config.publicKey}`;
}

async function deriveHkdf(ikm, salt, info, length) {
  const key = await crypto.subtle.importKey(
    "raw",
    ikm,
    "HKDF",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits({
    name: "HKDF",
    hash: "SHA-256",
    salt,
    info
  }, key, length * 8);

  return new Uint8Array(bits);
}

async function encryptPushMessage(subscription, message) {
  const userPublicKey = fromBase64url(subscription.p256dh);
  const authSecret = fromBase64url(subscription.auth);

  if (userPublicKey.length !== 65 || authSecret.length !== 16) {
    throw new Error("Invalid push subscription keys.");
  }

  const serverKeys = await crypto.subtle.generateKey(
    {
      name: "ECDH",
      namedCurve: "P-256"
    },
    true,
    ["deriveBits"]
  );

  const serverPublicKey = new Uint8Array(
    await crypto.subtle.exportKey("raw", serverKeys.publicKey)
  );

  const userKey = await crypto.subtle.importKey(
    "raw",
    userPublicKey,
    {
      name: "ECDH",
      namedCurve: "P-256"
    },
    false,
    []
  );

  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "ECDH",
        public: userKey
      },
      serverKeys.privateKey,
      256
    )
  );

  const keyInfo = concatBytes(
    encoder.encode("WebPush: info\0"),
    userPublicKey,
    serverPublicKey
  );

  const inputKeyMaterial = await deriveHkdf(
    sharedSecret,
    authSecret,
    keyInfo,
    32
  );

  const salt = crypto.getRandomValues(new Uint8Array(16));

  const contentKey = await deriveHkdf(
    inputKeyMaterial,
    salt,
    encoder.encode("Content-Encoding: aes128gcm\0"),
    16
  );

  const nonce = await deriveHkdf(
    inputKeyMaterial,
    salt,
    encoder.encode("Content-Encoding: nonce\0"),
    12
  );

  const aesKey = await crypto.subtle.importKey(
    "raw",
    contentKey,
    "AES-GCM",
    false,
    ["encrypt"]
  );

  const plainText = encoder.encode(
    JSON.stringify(message)
  );

  // Final record delimiter for aes128gcm.
  const paddedPlainText = concatBytes(
    plainText,
    new Uint8Array([2])
  );

  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv: nonce,
        tagLength: 128
      },
      aesKey,
      paddedPlainText
    )
  );

  // Record size: 4096 bytes, big-endian.
  const recordSize = new Uint8Array([0, 0, 16, 0]);

  // One-byte public key length followed by the ephemeral public key.
  const keyLength = new Uint8Array([serverPublicKey.length]);

  return concatBytes(
    salt,
    recordSize,
    keyLength,
    serverPublicKey,
    encrypted
  );
}

async function sendPush(subscription, message, env) {
  const endpoint = String(subscription.endpoint || "");

  if (!endpoint.startsWith("https://")) {
    throw new Error("Invalid push endpoint.");
  }

  const authorization = await createVapidAuthorization(endpoint, env);
  const encryptedBody = await encryptPushMessage(subscription, message);

  return fetch(endpoint, {
    method: "POST",
    headers: {
      "Authorization": authorization,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      // Deliver promptly and keep the push available while the device is offline.
      "TTL": "86400",
      "Urgency": "high"
    },
    body: encryptedBody
  });
}

/* Send a private Web Push only to devices subscribed to one ReadOn member. */
export async function sendUserPush(env, userId, notification) {
  try {
    if (!userId) return { ok: true, sent: 0 };
    const rows = await env.DB.prepare(`
      SELECT id, endpoint, p256dh, auth
      FROM push_subscriptions
      WHERE user_id = ?
    `).bind(userId).all();

    const payload = {
      title: String(notification.title || "ReadOn").slice(0, 150),
      body: String(notification.body || notification.message || "").slice(0, 500),
      message: String(notification.body || notification.message || "").slice(0, 500),
      url: String(notification.url || "/"),
      type: String(notification.type || "chat_message"),
      tag: String(notification.tag || ("readon-chat-" + randomId())).slice(0, 100),
      timestamp: new Date().toISOString()
    };

    let sent = 0;
    const expired = [];
    await Promise.all((rows.results || []).map(async subscription => {
      try {
        const response = await sendPush(subscription, payload, env);
        if (response.ok) sent++;
        else if (response.status === 404 || response.status === 410) expired.push(subscription.id);
        else console.error("PRIVATE CHAT PUSH PROVIDER ERROR", response.status);
      } catch (error) {
        console.error("PRIVATE CHAT PUSH ERROR", String(error));
      }
    }));

    if (expired.length) {
      await env.DB.batch(expired.map(id =>
        env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(id)
      ));
    }
    return { ok: true, sent, failed: Math.max(0, (rows.results || []).length - sent) };
  } catch (error) {
    console.error("PRIVATE CHAT PUSH ERROR", String(error));
    return { ok: false, sent: 0 };
  }
}

/*
Creates one notification record and sends push to all subscribed visitors.
eventKey is UNIQUE in the notifications table, preventing duplicates.
*/

export async function createNotification(env, notification) {
  try {
    const eventKey = String(notification.eventKey || "").trim();
    const type = String(notification.type || "general").trim();
    const title = String(notification.title || "ReadOn").trim().slice(0, 150);
    const message = String(notification.message || "").trim().slice(0, 500);
    const url = String(notification.url || "/").trim();

    if (!eventKey || !title || !message) {
      throw new Error("Notification information is incomplete.");
    }

    const safeUrl = url.startsWith("/") && !url.startsWith("//")
      ? url
      : "/";

    const result = await env.DB.prepare(`
      INSERT INTO notifications (
        id,
        event_key,
        type,
        title,
        message,
        url
      )
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(event_key) DO NOTHING
    `).bind(
      randomId(),
      eventKey,
      type,
      title,
      message,
      safeUrl
    ).run();

    if (!result.meta?.changes) {
      return {
        ok: true,
        duplicate: true,
        sent: 0
      };
    }

    const rows = await env.DB.prepare(`
      SELECT id, endpoint, p256dh, auth
      FROM push_subscriptions
    `).all();

    let sent = 0;
    let failed = 0;
    const expiredIds = [];

    const payload = {
      title,
      body: message,
      url: safeUrl,
      type,
      timestamp: new Date().toISOString()
    };

    for (const subscription of rows.results || []) {
      try {
        const response = await sendPush(subscription, payload, env);

        if (response.ok) {
          sent++;
        } else {
          failed++;

          if (response.status === 404 || response.status === 410) {
            expiredIds.push(subscription.id);
          }

          console.error("PUSH PROVIDER ERROR", {
            status: response.status,
            endpoint: subscription.endpoint
          });
        }
      } catch (error) {
        failed++;
        console.error("PUSH SEND ERROR", String(error));
      }
    }

    if (expiredIds.length) {
      const statements = expiredIds.map(id =>
        env.DB.prepare(
          "DELETE FROM push_subscriptions WHERE id = ?"
        ).bind(id)
      );

      await env.DB.batch(statements);
    }

    return {
      ok: true,
      sent,
      failed,
      removed: expiredIds.length
    };

  } catch (error) {
    console.error("CREATE NOTIFICATION ERROR", String(error));

    return {
      ok: false,
      error: String(error)
    };
  }
}

/*
=========================================
EXTENDED API ROUTES
=========================================
*/

export async function handleExtendedApi(req, env, url) {
  const path = url.pathname;
  const method = req.method;

  // Public global notification feed for the website header bell.
  if (path === "/api/notifications" && method === "GET") {
    try {
      const requested = Number(url.searchParams.get("limit") || 30);
      const limit = Number.isFinite(requested)
        ? Math.max(1, Math.min(50, Math.floor(requested)))
        : 30;

      const rows = await env.DB.prepare(`
        SELECT id, type, title, message, url, created_at
        FROM notifications
        ORDER BY created_at DESC, rowid DESC
        LIMIT ?
      `).bind(limit).all();

      return json({
        ok: true,
        notifications: rows.results || []
      });
    } catch (error) {
      console.error("NOTIFICATION FEED ERROR", String(error));
      return json({
        ok: false,
        error: "Notification লোড করা যায়নি।"
      }, 500);
    }
  }

  // Send a real server-side test push to the requesting device.
  if (path === "/api/push/test" && method === "POST") {
    try {
      const data = await req.json();
      const endpoint = String(data.endpoint || "").trim();
      if (!endpoint.startsWith("https://") || endpoint.length > 3000) {
        return json({ error: "Push endpoint সঠিক নয়।" }, 400);
      }
      const subscription = await env.DB.prepare(`
        SELECT id, endpoint, p256dh, auth
        FROM push_subscriptions
        WHERE endpoint = ?
      `).bind(endpoint).first();
      if (!subscription) {
        return json({ error: "এই ডিভাইসের Subscription সার্ভারে পাওয়া যায়নি। আবার Enable করুন।" }, 404);
      }
      const response = await sendPush(subscription, {
        title: "ReadOn Notification Test",
        body: "ReadOn থেকে টেস্ট নোটিফিকেশন। ফোনে নোটিফিকেশন ও সাউন্ড সেটিংস ঠিক থাকলে এটি দেখা যাবে।",
        url: "/",
        timestamp: new Date().toISOString(),
        tag: "readon-test-" + Date.now()
      }, env);
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        if (response.status === 404 || response.status === 410) {
          await env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(subscription.id).run();
        }
        console.error("PUSH TEST PROVIDER ERROR", response.status, detail.slice(0, 500));
        return json({ error: "Push provider error (" + response.status + "). VAPID key বা subscription পরীক্ষা করুন।" }, 502);
      }
      return json({ ok: true, message: "সার্ভার টেস্ট Push পাঠিয়েছে। ফোনে পৌঁছাতে কিছুক্ষণ লাগতে পারে।" });
    } catch (error) {
      console.error("PUSH TEST ERROR", String(error));
      return json({ error: "Push test ব্যর্থ: " + String(error).slice(0, 220) }, 500);
    }
  }

  // Public VAPID key.
  if (path === "/api/push/public-key" && method === "GET") {
    try {
      const config = getVapidConfig(env);

      return json({
        ok: true,
        publicKey: config.publicKey
      });
    } catch (error) {
      console.error("VAPID CONFIG ERROR", String(error));

      return json({
        error: "Push Notification configuration is incomplete.",
        configStatus: getVapidConfigStatus(env)
      }, 500);
    }
  }

  // Anyone can subscribe: anonymous visitors and logged-in users.
  if (path === "/api/push/subscribe" && method === "POST") {
    try {
      const data = await req.json();

      const endpoint = String(data.endpoint || "").trim();
      const p256dh = String(data.keys?.p256dh || "").trim();
      const authKey = String(data.keys?.auth || "").trim();

      if (
        !endpoint.startsWith("https://") ||
        endpoint.length > 3000 ||
        !p256dh ||
        !authKey
      ) {
        return json({
          error: "Invalid Push Subscription."
        }, 400);
      }

      // Validate the subscription key encoding.
      const publicKeyBytes = fromBase64url(p256dh);
      const authBytes = fromBase64url(authKey);

      if (publicKeyBytes.length !== 65 || authBytes.length !== 16) {
        return json({
          error: "Invalid Push Subscription Keys."
        }, 400);
      }

      let userId = null;

      try {
        const user = await getLoggedInUser(req, env);
        userId = user?.id || null;
      } catch (error) {
        console.error("PUSH USER LOOKUP ERROR", String(error));
      }

      await env.DB.prepare(`
        INSERT INTO push_subscriptions (
          id,
          user_id,
          endpoint,
          p256dh,
          auth
        )
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(endpoint)
        DO UPDATE SET
          user_id = excluded.user_id,
          p256dh = excluded.p256dh,
          auth = excluded.auth,
          updated_at = CURRENT_TIMESTAMP
      `).bind(
        randomId(),
        userId,
        endpoint,
        p256dh,
        authKey
      ).run();

      return json({
        ok: true,
        message: "Push Notification Subscription সংরক্ষণ হয়েছে।"
      }, 201);

    } catch (error) {
      console.error("PUSH SUBSCRIBE ERROR", String(error));

      return json({
        error: "Push Subscription সংরক্ষণ করা যায়নি।"
      }, 500);
    }
  }

  // All remaining extended management routes require Main Admin.
  const userStatusMatch = path.match(
    /^\/api\/users\/([^/]+)\/status$/
  );

  const userDeleteMatch = path.match(
    /^\/api\/users\/([^/]+)$/
  );

  if (!userStatusMatch && !(userDeleteMatch && method === "DELETE")) {
    return null;
  }

  let admin;

  try {
    admin = await getLoggedInUser(req, env);
  } catch (error) {
    console.error("EXTENDED AUTH ERROR", String(error));
    return json({ error: "Unauthorized" }, 401);
  }

  if (!admin) {
    return json({ error: "Unauthorized" }, 401);
  }

  if (!isMainAdmin(admin, env)) {
    return json({
      error: "শুধু Main Admin User Active, Inactive অথবা Delete করতে পারবেন।"
    }, 403);
  }

  // Main Admin: activate or deactivate user.
  if (userStatusMatch && method === "PATCH") {
    const targetId = decodeURIComponent(userStatusMatch[1]);

    const data = await req.json().catch(() => ({}));

    if (
      typeof data.is_active !== "boolean" &&
      data.is_active !== 0 &&
      data.is_active !== 1
    ) {
      return json({
        error: "is_active অবশ্যই true অথবা false হতে হবে।"
      }, 400);
    }

    const active = data.is_active === true || data.is_active === 1
      ? 1
      : 0;

    if (targetId === admin.id) {
      return json({
        error: "নিজের Account Inactive করতে পারবেন না।"
      }, 403);
    }

    const target = await env.DB.prepare(`
      SELECT id, email, is_active
      FROM users
      WHERE id = ?
    `).bind(targetId).first();

    if (!target) {
      return json({ error: "User not found" }, 404);
    }

    if (isMainAdmin(target, env)) {
      return json({
        error: "Main Admin Account-এর Status পরিবর্তন করা যাবে না।"
      }, 403);
    }

    if (Number(target.is_active) === active) {
      return json({
        ok: true,
        is_active: active,
        message: active
          ? "User ইতোমধ্যে Active আছেন।"
          : "User ইতোমধ্যে Inactive আছেন।"
      });
    }

    if (active === 0) {
      await env.DB.batch([
        env.DB.prepare(`
          UPDATE users
          SET is_active = 0
          WHERE id = ?
        `).bind(targetId),

        env.DB.prepare(`
          DELETE FROM sessions
          WHERE user_id = ?
        `).bind(targetId)
      ]);
    } else {
      await env.DB.prepare(`
        UPDATE users
        SET is_active = 1
        WHERE id = ?
      `).bind(targetId).run();
    }

    return json({
      ok: true,
      user_id: targetId,
      is_active: active,
      message: active
        ? "User Account Active করা হয়েছে।"
        : "User Account Inactive করা হয়েছে এবং পুরোনো Login Session বাতিল হয়েছে।"
    });
  }

  // Main Admin: delete user.
  if (userDeleteMatch && method === "DELETE") {
    const targetId = decodeURIComponent(userDeleteMatch[1]);

    if (targetId === admin.id) {
      return json({
        error: "নিজের Account Delete করতে পারবেন না।"
      }, 403);
    }

    const target = await env.DB.prepare(`
      SELECT id, email
      FROM users
      WHERE id = ?
    `).bind(targetId).first();

    if (!target) {
      return json({ error: "User not found" }, 404);
    }

    if (isMainAdmin(target, env)) {
      return json({
        error: "Main Admin Account Delete করা যাবে না।"
      }, 403);
    }

    try {
      // Do not delete authored articles, comments or reviews.
      // If foreign-key dependencies exist, the delete is rejected.
      await env.DB.batch([
        env.DB.prepare(`
          DELETE FROM sessions
          WHERE user_id = ?
        `).bind(targetId),

        env.DB.prepare(`
          DELETE FROM push_subscriptions
          WHERE user_id = ?
        `).bind(targetId),

        env.DB.prepare(`
          DELETE FROM users
          WHERE id = ?
        `).bind(targetId)
      ]);

      return json({
        ok: true,
        user_id: targetId,
        message: "User Account Delete করা হয়েছে।"
      });

    } catch (error) {
      console.error("DELETE USER ERROR", String(error));

      return json({
        error: "এই User-এর সঙ্গে Article অথবা অন্য তথ্য যুক্ত থাকায় Delete করা যাচ্ছে না। User-কে Inactive করে রাখুন।"
      }, 409);
    }
  }

  return null;
}
