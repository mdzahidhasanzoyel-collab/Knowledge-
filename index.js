import { handleExtendedApi, createNotification, sendUserPush } from "./index2.js";

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers
    }
  });


async function enhanceHtmlResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  if (!response.ok || !contentType.toLowerCase().includes("text/html")) return response;

  let html = await response.text();
  html = html
    .replace(/(<link\b[^>]*href=["'])\/chat\.css(?:\?[^"']*)?(["'])/gi, '$1/chat.css?v=20270102.2$2')
    .replace(/(<script\b[^>]*src=["'])\/chat\.js(?:\?[^"']*)?(["'])/gi, '$1/chat.js?v=20270102.2$2');
  const headAssets = [
    ['stylesheet', '<link rel="stylesheet" href="/theme.css">', /<link\b[^>]*href=["']\/theme\.css(?:\?[^"']*)?["']/i],
    ['theme-script', '<script src="/theme.js" defer></script>', /<script\b[^>]*src=["']\/theme\.js(?:\?[^"']*)?["']/i],
    ['chat-style', '<link rel="stylesheet" href="/chat.css">', /<link\b[^>]*href=["']\/chat\.css(?:\?[^"']*)?["']/i]
  ];
  for (const [, tag, pattern] of headAssets) {
    if (!pattern.test(html)) {
      html = html.replace(/<\/head>/i, tag + "\n</head>");
    }
  }

  const bodyAssets = [
    ['translator', '<script src="/translate.js" defer></script>', /<script\b[^>]*src=["']\/translate\.js(?:\?[^"']*)?["']/i],
    ['notifications', '<script src="/push.js" defer></script>', /<script\b[^>]*src=["']\/push\.js(?:\?[^"']*)?["']/i],
    ['app-update', '<script src="/app-update.js?v=20270102.2" defer></script>', /<script\b[^>]*src=["']\/app-update\.js(?:\?[^"']*)?["']/i],
    ['live-chat', '<script src="/chat.js" defer></script>', /<script\b[^>]*src=["']\/chat\.js(?:\?[^"']*)?["']/i]
  ];
  if (html.includes('src="/admin.js"')) bodyAssets.pop();
  for (const [, tag, pattern] of bodyAssets) {
    if (!pattern.test(html)) {
      html = html.replace(/<\/body>/i, tag + "\n</body>");
    }
  }

  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  return new Response(html, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

const cookie = (name, value, maxAge = 86400) =>
  `${name}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;

const randomId = () => crypto.randomUUID();

const hex = buffer =>
  [...new Uint8Array(buffer)]
    .map(x => x.toString(16).padStart(2, "0"))
    .join("");

async function digest(value) {
  return hex(await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  ));
}

async function sha1(value) {
  return hex(await crypto.subtle.digest(
    "SHA-1",
    new TextEncoder().encode(value)
  ));
}

async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: new TextEncoder().encode(salt),
    iterations: 100000,
    hash: "SHA-256"
  }, key, 256);

  return `${salt}:${hex(bits)}`;
}

async function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const separator = stored.indexOf(":");
  const salt = stored.slice(0, separator);
  return (await passwordHash(password, salt)) === stored;
}

async function body(req) {
  try {
    const data = await req.json();
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

function getCookie(req, name) {
  const raw = req.headers.get("Cookie") || "";
  const item = raw.split(";")
    .map(x => x.trim())
    .find(x => x.startsWith(name + "="));
  return item ? item.slice(name.length + 1) : "";
}

const REACTION_TYPES = [
  "like",
  "love",
  "angry",
  "smile",
  "confusion",
  "dua"
];

function emptyReactionCounts() {
  return {
    like: 0,
    love: 0,
    angry: 0,
    smile: 0,
    confusion: 0,
    dua: 0
  };
}

async function getVisitor(req) {
  let visitor = getCookie(req, "knowledge_visitor");
  const fresh = !visitor;
  if (!visitor) visitor = randomId();
  return { visitor, fresh };
}

async function getReactionData(env, postId, visitorId) {
  const [countRows, mine] = await Promise.all([
    env.DB.prepare(`
      SELECT reaction, COUNT(*) AS total
      FROM post_reactions
      WHERE post_id = ?
      GROUP BY reaction
    `).bind(postId).all(),

    env.DB.prepare(`
      SELECT reaction
      FROM post_reactions
      WHERE post_id = ? AND visitor_id = ?
    `).bind(postId, visitorId).first()
  ]);

  const counts = emptyReactionCounts();

  for (const row of countRows.results || []) {
    if (REACTION_TYPES.includes(row.reaction)) {
      counts[row.reaction] = Number(row.total || 0);
    }
  }

  return {
    reactions: counts,
    my_reaction: mine?.reaction || null
  };
}

async function attachPostReactions(env, posts, visitorId) {
  const countsByPost = {};
  const mineByPost = {};

  for (const post of posts) {
    countsByPost[post.id] = emptyReactionCounts();
  }

  const [countRows, mineRows] = await Promise.all([
    env.DB.prepare(`
      SELECT post_id, reaction, COUNT(*) AS total
      FROM post_reactions
      GROUP BY post_id, reaction
    `).all(),

    env.DB.prepare(`
      SELECT post_id, reaction
      FROM post_reactions
      WHERE visitor_id = ?
    `).bind(visitorId).all()
  ]);

  for (const row of countRows.results || []) {
    if (
      countsByPost[row.post_id] &&
      REACTION_TYPES.includes(row.reaction)
    ) {
      countsByPost[row.post_id][row.reaction] =
        Number(row.total || 0);
    }
  }

  for (const row of mineRows.results || []) {
    if (countsByPost[row.post_id]) {
      mineByPost[row.post_id] = row.reaction;
    }
  }

  return posts.map(post => ({
    ...post,
    reactions: countsByPost[post.id] || emptyReactionCounts(),
    my_reaction: mineByPost[post.id] || null
  }));
}

const PERMISSION_KEYS = [
  "dashboard_view",
  "article_write",
  "article_view_all",
  "article_edit_all",
  "article_publish",
  "article_delete",
  "comments_view",
  "comments_moderate",
  "comments_delete",
  "comment_reply",
  "reviews_view",
  "reviews_delete",
  "users_manage",
  "footer_manage",
  "settings_manage",
  "writer_profile_edit"
];

function getPermissions(value) {
  try {
    const parsed = typeof value === "string"
      ? JSON.parse(value || "{}")
      : value || {};

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }

    const result = {};
    for (const key of PERMISSION_KEYS) {
      if (parsed[key] === true) result[key] = true;
    }
    return result;
  } catch {
    return {};
  }
}

function isMainAdmin(user, env) {
  const mainEmail = String(env.ADMIN_EMAIL || "").trim().toLowerCase();
  return Boolean(
    user &&
    mainEmail &&
    String(user.email || "").trim().toLowerCase() === mainEmail
  );
}

function can(user, env, permission) {
  if (!user) return false;
  if (isMainAdmin(user, env)) return true;

  if (
    permission === "article_write" &&
    user.account_type &&
    user.account_type !== "writer"
  ) {
    return false;
  }

  return getPermissions(user.permissions)[permission] === true;
}

function forbidden(message = "আপনার এই কাজের অনুমতি নেই।") {
  return json({ error: message }, 403);
}

async function auth(req, env) {
  const token = getCookie(req, "knowledge_session");
  if (!token) return null;

  const row = await env.DB.prepare(`
    SELECT
      users.id,
      users.email,
      users.role,
      users.permissions,
      users.display_name,
      users.display_name,
users.bio,
users.photo_url,
users.website_url,
users.account_type,
users.is_active
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ?
      AND sessions.expires_at > ?
  `)
    .bind(await digest(token), Date.now())
    .first();

  if (!row || Number(row.is_active) !== 1) return null;

  return {
    ...row,
    permissions: getPermissions(row.permissions),
    is_main_admin: isMainAdmin(row, env)
  };
}

// Registration table
async function ensureRegistrationTable(env) {
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS registration_requests (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      father_name TEXT NOT NULL,
      address TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      permissions TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      reviewed_at TEXT,
      reviewed_by TEXT
    )
  `).run();
}
// Editable public footer settings. Created safely without a separate migration.
async function ensureFooterSettingsTable(env) {
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS site_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `).run();
}

const DEFAULT_NAVIGATION_FEATURES = [{"id":"home","title_bn":"হোম","title_en":"Home","description_bn":"ReadOn-এর মূল পাতায় ফিরে যান।","description_en":"Return to the ReadOn homepage.","url":"#home"},{"id":"latest","title_bn":"সর্বশেষ","title_en":"Latest","description_bn":"নতুন প্রকাশিত লেখা ও আপডেট দেখুন।","description_en":"Explore newly published articles and updates.","url":"#latest"},{"id":"services","title_bn":"আমাদের সেবা","title_en":"Our Services","description_bn":"ReadOn-এর সেবা ও সুবিধাগুলো দেখুন।","description_en":"Explore ReadOn services and features.","url":"#services"},{"id":"ebooks","title_bn":"ই-বুক","title_en":"E-Books","description_bn":"ই-বুক পড়ুন ও ডাউনলোড করুন।","description_en":"Read and download e-books.","url":"#ebooks"},{"id":"news","title_bn":"News Portal","title_en":"News Portal","description_bn":"সর্বশেষ সংবাদ ও গুরুত্বপূর্ণ আপডেট পড়ুন।","description_en":"Read the latest news and important updates.","url":"/news.html"},{"id":"jobs","title_bn":"Job","title_en":"Jobs","description_bn":"চাকরি ও ক্যারিয়ার সম্পর্কিত তথ্য দেখুন।","description_en":"Explore jobs and career opportunities.","url":"/?section=job"},{"id":"mistry-lagbe","title_bn":"Mistry Lagbe","title_en":"Mistry Lagbe","description_bn":"সার্ভিস ও কাজের প্রয়োজনীয় তথ্য দেখুন।","description_en":"Find services and skilled professionals.","url":"/mistry-lagbe/"},{"id":"writers","title_bn":"লেখক","title_en":"Writers","description_bn":"লেখক ও তাঁদের প্রকাশিত লেখা দেখুন।","description_en":"Meet writers and explore their publications.","url":"#writers"},{"id":"about","title_bn":"আমাদের সম্পর্কে","title_en":"About","description_bn":"ReadOn সম্পর্কে আরও জানুন।","description_en":"Learn more about ReadOn.","url":"#about"}];

const DEFAULT_FOOTER_SETTINGS = {
  tagline: "জ্ঞান • গল্প • অনুপ্রেরণা",
  description: "ReadOn হলো জ্ঞান, গল্প, সংবাদ ও চিন্তাশীল পাঠের একটি স্বাধীন ডিজিটাল প্ল্যাটফর্ম।",
  about_title: "ReadOn সম্পর্কে",
  about_text: "শেখা, জানা এবং অভিজ্ঞতা ভাগ করে নেওয়ার একটি উন্মুক্ত পাঠপরিসর।",
  email: "",
  phone: "",
  address: "বাংলাদেশ",
  facebook: "",
  youtube: "",
  instagram: "",
  linkedin: "",
  copyright: "All rights reserved.",
  show_news: "1",
  show_about: "1",
  show_contact: "1",
  show_social: "1"
};

// ReadOn E-Book library schema (created safely on first use).
async function ensureEbookTable(env) {
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS ebooks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL,
      file_url TEXT NOT NULL,
      public_id TEXT NOT NULL DEFAULT '',
      file_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `).run();
}

// Add the optional News Portal visibility flag without changing existing articles.
async function ensurePostNewsSchema(env) {
  const result = await env.DB.prepare("PRAGMA table_info(posts)").all();
  const columns = result.results || [];
  if (!columns.some(column => column.name === "is_news")) {
    await env.DB.prepare("ALTER TABLE posts ADD COLUMN is_news INTEGER NOT NULL DEFAULT 0").run();
  }
}

// Content type and category schema for ReadOn Article / News / Post / Job sections.
async function ensureContentSchema(env) {
  await ensurePostNewsSchema(env);
  const columns = await env.DB.prepare("PRAGMA table_info(posts)").all();
  if (!(columns.results || []).some(column => column.name === "post_type")) {
    await env.DB.prepare("ALTER TABLE posts ADD COLUMN post_type TEXT NOT NULL DEFAULT 'article'").run();
    await env.DB.prepare("UPDATE posts SET post_type = 'news' WHERE is_news = 1").run();
  }
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS content_categories (
      id TEXT PRIMARY KEY,
      content_type TEXT NOT NULL,
      name TEXT NOT NULL COLLATE NOCASE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(content_type, name)
    )
  `).run();
}


// Account Type Database Migration
async function ensureAccountTypeSchema(env) {
  await ensureRegistrationTable(env);
  await ensurePostNewsSchema(env);

  const tables = ["users", "registration_requests"];

  for (const table of tables) {
    const result = await env.DB
      .prepare(`PRAGMA table_info(${table})`)
      .all();

    const columns = result.results || [];

    if (!columns.some(column => column.name === "account_type")) {
      await env.DB.prepare(`
        ALTER TABLE ${table}
        ADD COLUMN account_type TEXT NOT NULL DEFAULT 'writer'
      `).run();
    }
  }
}
const cleanPost = p => ({
  id: p.id,
  title_bn: p.title_bn,
  title_en: p.title_en,
  slug: p.slug,
  excerpt_bn: p.excerpt_bn,
  excerpt_en: p.excerpt_en,
  body_bn: p.body_bn,
  body_en: p.body_en,
  image: p.image,
  author_name: p.author_name || "",
  author_id: p.author_id || "",
  writer_display_name: p.writer_display_name || "",
  writer_photo_url: p.writer_photo_url || "",
  writer_bio: p.writer_bio || "",
  writer_website_url: p.writer_website_url || "",
  category: p.category,
  is_news: Number(p.is_news || 0) === 1 ? 1 : 0,
  post_type: String(p.post_type || (Number(p.is_news || 0) === 1 ? "news" : "article")),
  tags: p.tags,
  status: p.status,
  views: p.views,
  created_at: p.created_at,
  rating_average: Number(p.rating_average || 0),
  review_count: Number(p.review_count || 0)
});

const postSelect = `
  SELECT
    p.*,
    u.display_name AS writer_display_name,
    u.photo_url AS writer_photo_url,
    u.bio AS writer_bio,
    u.website_url AS writer_website_url,
    COALESCE((
      SELECT ROUND(AVG(r.rating), 1)
      FROM reviews r WHERE r.post_id = p.id
    ), 0) AS rating_average,
    (
      SELECT COUNT(*) FROM reviews r WHERE r.post_id = p.id
    ) AS review_count
  FROM posts p
  LEFT JOIN users u ON u.id = p.author_id
`;

async function getPublishedPost(env, slug) {
  return env.DB.prepare(`
    ${postSelect}
    WHERE p.slug = ?
      AND p.status = 'published'
      AND (p.author_id IS NULL OR u.is_active = 1)
  `).bind(slug).first();
}

async function cloudinaryConfig(env) {
  const names = [
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET"
  ];

  const missing = names.filter(name =>
    !String(env[name] || "").trim()
  );

  return {
    ok: missing.length === 0,
    missing
  };
}

async function cloudinarySignature(params, secret) {
  const canonical = Object.keys(params)
    .sort()
    .map(key => `${key}=${params[key]}`)
    .join("&");

  return sha1(canonical + secret);
}

function cleanProfile(user) {
  return {
    id: user.id,
    display_name: user.display_name || user.author_name || "লেখক",
    bio: user.bio || "",
    photo_url: user.photo_url || "",
    website_url: user.website_url || "",
    article_count: Number(user.article_count || 0)
  };
}

function validHttpUrl(value) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

// Service helpers
function cleanService(service) {
  return {
    id: service.id,
    title: service.title,
    slug: service.slug,
    short_description: service.short_description || "",
    description: service.description || "",
    image_url: service.image_url || "",
    button_text: service.button_text || "বিস্তারিত দেখুন",
    button_url: service.button_url || "",
    status: service.status,
    sort_order: Number(service.sort_order || 0),
    created_at: service.created_at,
    updated_at: service.updated_at
  };
}

function makeSlug(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}-]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

function validServiceButtonUrl(value) {
  if (!value) return true;

  const text = String(value).trim();

  if (text.startsWith("/") && !text.startsWith("//")) {
    return !text.includes("\\");
  }

  return validHttpUrl(text);
}

function validateService(data) {
  const title = String(data.title || "").trim();
  const slug = makeSlug(data.slug || title);
  const shortDescription = String(data.short_description || "").trim();
  const description = String(data.description || "").trim();
  const imageUrl = String(data.image_url || "").trim();
  const buttonText = String(data.button_text || "বিস্তারিত দেখুন").trim();
  const buttonUrl = String(data.button_url || "").trim();
  const status = data.status === "published" ? "published" : "draft";
  const sortOrder = Number(data.sort_order || 0);

  if (!title || title.length > 150) {
    return { error: "Service Title দিন (সর্বোচ্চ ১৫০ অক্ষর)।" };
  }
  if (!slug || slug.length > 180) {
    return { error: "Service Slug সঠিক নয়।" };
  }
  if (shortDescription.length > 500) {
    return { error: "Short Description সর্বোচ্চ ৫০০ অক্ষরের হতে পারবে।" };
  }
  if (description.length > 15000) {
    return { error: "Description সর্বোচ্চ ১৫০০০ অক্ষরের হতে পারবে।" };
  }
  if (
    imageUrl.length > 1000 ||
    buttonUrl.length > 1000 ||
    !validHttpUrl(imageUrl) ||
    !validServiceButtonUrl(buttonUrl)
  ) {
    return { error: "Image URL অথবা Button URL সঠিক নয়।" };
  }
  if (buttonText.length > 80) {
    return { error: "Button Text সর্বোচ্চ ৮০ অক্ষরের হতে পারবে।" };
  }
  if (!Number.isFinite(sortOrder)) {
    return { error: "Sort Order সঠিক সংখ্যা হতে হবে।" };
  }

  return {
    value: {
      title,
      slug,
      short_description: shortDescription,
      description,
      image_url: imageUrl,
      button_text: buttonText || "বিস্তারিত দেখুন",
      button_url: buttonUrl,
      status,
      sort_order: Math.trunc(sortOrder)
    }
  };
}

// Demo Website Builder helpers
const DEMO_CATEGORIES = [
  "restaurant",
  "fashion",
  "electronics",
  "ecommerce",
  "corporate",
  "portfolio"
];

const DEMO_TEMPLATES = [
  "universal",
  "category"
];

function validateDemo(data) {
  const businessName = String(data.business_name || "").trim();
  const category = String(data.category || "").trim().toLowerCase();
  const template = String(data.template || "category").trim().toLowerCase();

  if (!businessName || businessName.length > 120) {
    return { error: "Business Name দিন (সর্বোচ্চ ১২০ অক্ষর)।" };
  }

  if (!DEMO_CATEGORIES.includes(category)) {
    return { error: "সঠিক Business Category নির্বাচন করুন।" };
  }

  if (!DEMO_TEMPLATES.includes(template)) {
    return { error: "সঠিক Website Template নির্বাচন করুন।" };
  }

  const suppliedData = data.data && typeof data.data === "object" &&
    !Array.isArray(data.data) ? data.data : {};

  const allowedFields = [
    "tagline",
    "description",
    "phone",
    "email",
    "address",
    "logo_url",
    "cover_url",
    "primary_color",
    "secondary_color",
    "products",
    "services",
    "about",
    "social_links",
    "opening_hours",
    "currency",
    "owner_name"
  ];

  const cleanData = {};

  for (const key of allowedFields) {
    if (suppliedData[key] === undefined || suppliedData[key] === null) continue;

    const value = suppliedData[key];

    if (typeof value === "string") {
      cleanData[key] = value.trim().slice(0, key === "description" || key === "about" ? 3000 : 1000);
    } else if (Array.isArray(value)) {
      cleanData[key] = value.slice(0, 30).map(item => {
        if (typeof item === "string") return item.slice(0, 500);
        if (item && typeof item === "object" && !Array.isArray(item)) {
          const safeItem = {};
          for (const [itemKey, itemValue] of Object.entries(item)) {
            if (
              typeof itemKey === "string" &&
              ["name", "title", "description", "price", "image", "image_url", "category", "url"].includes(itemKey) &&
              ["string", "number"].includes(typeof itemValue)
            ) {
              safeItem[itemKey] = String(itemValue).slice(0, 500);
            }
          }
          return safeItem;
        }
        return null;
      }).filter(Boolean);
    } else if (typeof value === "object") {
      const safeObject = {};
      for (const [subKey, subValue] of Object.entries(value).slice(0, 20)) {
        if (
          typeof subKey === "string" &&
          ["string", "number"].includes(typeof subValue)
        ) {
          safeObject[subKey.slice(0, 60)] = String(subValue).slice(0, 500);
        }
      }
      cleanData[key] = safeObject;
    } else if (typeof value === "number" || typeof value === "boolean") {
      cleanData[key] = value;
    }
  }

  const dataJson = JSON.stringify(cleanData);

  if (dataJson.length > 16000) {
    return { error: "Demo Website-এর তথ্য অনেক বড়। অনুগ্রহ করে তথ্য কমিয়ে দিন।" };
  }

  for (const field of ["logo_url", "cover_url"]) {
    if (cleanData[field] && !validHttpUrl(cleanData[field])) {
      return { error: "Logo অথবা Cover Image URL সঠিক নয়।" };
    }
  }

  return {
    value: {
      business_name: businessName,
      category,
      template,
      data_json: dataJson
    }
  };
}

function cleanDemo(demo) {
  let data = {};
  try {
    data = JSON.parse(demo.data_json || "{}");
  } catch {
    data = {};
  }

  return {
    id: demo.id,
    business_name: demo.business_name,
    category: demo.category,
    template: demo.template,
    data,
    status: demo.status,
    created_at: demo.created_at,
    expires_at: demo.expires_at
  };
}

async function handleApi(req, env, url, ctx) {
  const extendedResponse = await handleExtendedApi(req, env, url);
  if (extendedResponse) return extendedResponse;

  const path = url.pathname;
  const method = req.method;


  // Registered-member private messaging for Kotha.
  if (path.startsWith("/api/community-chat/")) {
    const member = await auth(req, env);
    if (!member) return json({ error: "কথা ব্যবহার করতে আগে Login করুন।" }, 401);

    // Return the configured Metered TURN ICE servers to authenticated Kotha members.
    if (path === "/api/community-chat/ice-servers" && method === "GET") {
      const rawIceServers = String(env.METERED_ICE_SERVERS || "").trim();
      const fallbackIceServers = [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" }
      ];

      if (!rawIceServers) {
        return json({ iceServers: fallbackIceServers, configured: false });
      }

      try {
        const parsed = JSON.parse(rawIceServers);
        if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 10) {
          throw new Error("ICE server list must be an array with 1–10 entries.");
        }

        const iceServers = parsed.map(server => {
          if (!server || typeof server !== "object" || Array.isArray(server)) {
            throw new Error("Invalid ICE server entry.");
          }
          const urls = Array.isArray(server.urls) ? server.urls : [server.urls];
          if (!urls.length || urls.length > 10 || urls.some(value =>
            typeof value !== "string" || !/^(stun|stuns|turn|turns):/i.test(value)
          )) {
            throw new Error("Invalid ICE server URL.");
          }
          const clean = { urls };
          if (typeof server.username === "string" && server.username) {
            clean.username = server.username;
          }
          if (typeof server.credential === "string" && server.credential) {
            clean.credential = server.credential;
          }
          return clean;
        });

        return json({ iceServers, configured: true });
      } catch (error) {
        console.error("METERED ICE CONFIG ERROR:", String(error));
        return json({ error: "Metered ICE configuration is invalid." }, 500);
      }
    }
    await env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS community_conversations (
        id TEXT PRIMARY KEY,
        user_one TEXT NOT NULL,
        user_two TEXT NOT NULL,
        last_message TEXT NOT NULL DEFAULT '',
        last_message_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_one,user_two)
      )
    `).run();
    await env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS community_messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        sender_id TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `).run();
    const isMember = async id => env.DB.prepare(
      "SELECT id FROM community_conversations WHERE id = ? AND (user_one = ? OR user_two = ?)"
    ).bind(id, member.id, member.id).first();

    await env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS community_presence (
        user_id TEXT PRIMARY KEY,
        last_seen TEXT NOT NULL
      )
    `).run();

    if (path === "/api/community-chat/presence" && method === "POST") {
      const now = Date.now();
      const previous = await env.DB.prepare(
        "SELECT last_seen FROM community_presence WHERE user_id = ?"
      ).bind(member.id).first();
      const previousTime = previous?.last_seen ? Date.parse(previous.last_seen) : 0;
      const becameOnline = !previous || !Number.isFinite(previousTime) || now - previousTime > 120000;
      await env.DB.prepare(`
        INSERT INTO community_presence (user_id, last_seen)
        VALUES (?, ?)
        ON CONFLICT(user_id) DO UPDATE SET last_seen = excluded.last_seen
      `).bind(member.id, new Date(now).toISOString()).run();
      if (becameOnline && ctx?.waitUntil) {
        const displayName = String(member.display_name || member.email || "ReadOn Member").slice(0, 100);
        ctx.waitUntil(createNotification(env, {
          eventKey: `presence:${member.id}:${Math.floor(now / 300000)}`,
          type: "online",
          title: "ReadOn-এ একজন Online",
          message: displayName + " এখন ReadOn-এ Online আছেন।",
          url: "/kotha"
        }));
      }
      return json({ ok: true, online: true });
    }

    await env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS community_friendships (
        id TEXT PRIMARY KEY,
        requester_id TEXT NOT NULL,
        addressee_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(requester_id,addressee_id)
      )
    `).run();

    if (path === "/api/community-chat/friends" && method === "GET") {
      const rows = await env.DB.prepare(`
        SELECT f.id AS friendship_id, f.status, f.requester_id, f.addressee_id,
          CASE WHEN f.requester_id = ? THEN u2.id ELSE u1.id END AS user_id,
          CASE WHEN f.requester_id = ? THEN COALESCE(u2.display_name,u2.email) ELSE COALESCE(u1.display_name,u1.email) END AS display_name,
          CASE WHEN f.requester_id = ? THEN u2.photo_url ELSE u1.photo_url END AS photo_url,
          CASE WHEN p.last_seen IS NOT NULL AND julianday('now') - julianday(p.last_seen) < (2.0/1440.0) THEN 1 ELSE 0 END AS online
        FROM community_friendships f
        JOIN users u1 ON u1.id=f.requester_id
        JOIN users u2 ON u2.id=f.addressee_id
        LEFT JOIN community_presence p ON p.user_id = CASE WHEN f.requester_id = ? THEN u2.id ELSE u1.id END
        WHERE (f.requester_id=? OR f.addressee_id=?) AND f.status IN ('accepted','pending')
        ORDER BY f.updated_at DESC
      `).bind(member.id,member.id,member.id,member.id,member.id,member.id).all();
      const all = rows.results || [];
      return json({
        friends: all.filter(x => x.status === "accepted"),
        requests: all.filter(x => x.status === "pending" && x.addressee_id === member.id)
      });
    }

    if (path === "/api/community-chat/friends/request" && method === "POST") {
      const data = await body(req);
      const otherId = String(data.user_id || "");
      if (!otherId || otherId === member.id) return json({error:"সঠিক Member নির্বাচন করুন।"},400);
      const other = await env.DB.prepare("SELECT id FROM users WHERE id=? AND is_active=1").bind(otherId).first();
      if (!other) return json({error:"এই Member পাওয়া যায়নি।"},404);
      const existing = await env.DB.prepare(`
        SELECT * FROM community_friendships
        WHERE (requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?)
        LIMIT 1
      `).bind(member.id,otherId,otherId,member.id).first();
      if (existing?.status === "accepted") return json({ok:true,status:"friend"});
      if (existing?.status === "pending" && existing.addressee_id === member.id) {
        await env.DB.prepare("UPDATE community_friendships SET status='accepted',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(existing.id).run();
        return json({ok:true,status:"friend"});
      }
      if (existing) return json({ok:true,status:"sent"});
      await env.DB.prepare("INSERT INTO community_friendships (id,requester_id,addressee_id) VALUES (?,?,?)").bind(randomId(),member.id,otherId).run();
      return json({ok:true,status:"sent"},201);
    }

    if (path === "/api/community-chat/friends/respond" && method === "POST") {
      const data = await body(req);
      const requestId = String(data.request_id || "");
      const action = String(data.action || "");
      if (!["accept","decline"].includes(action)) return json({error:"সঠিক সিদ্ধান্ত নির্বাচন করুন।"},400);
      const request = await env.DB.prepare("SELECT id FROM community_friendships WHERE id=? AND addressee_id=? AND status='pending'").bind(requestId,member.id).first();
      if (!request) return json({error:"Friend request পাওয়া যায়নি।"},404);
      if (action === "accept") {
        await env.DB.prepare("UPDATE community_friendships SET status='accepted',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(requestId).run();
      } else {
        await env.DB.prepare("DELETE FROM community_friendships WHERE id=?").bind(requestId).run();
      }
      return json({ok:true,status:action});
    }

    if (path === "/api/community-chat/users" && method === "GET") {
      const q = String(url.searchParams.get("q") || "").trim().slice(0, 80);
      const rows = await env.DB.prepare(`
        SELECT u.id, u.display_name, u.email, u.photo_url, u.account_type,
          CASE WHEN p.last_seen IS NOT NULL AND julianday('now') - julianday(p.last_seen) < (2.0/1440.0) THEN 1 ELSE 0 END AS online,
          CASE
            WHEN f.status = 'accepted' THEN 'friend'
            WHEN f.status = 'pending' AND f.requester_id = ? THEN 'sent'
            WHEN f.status = 'pending' AND f.addressee_id = ? THEN 'received'
            ELSE 'none'
          END AS friendship_status,
          CASE WHEN f.status = 'pending' AND f.addressee_id = ? THEN f.id ELSE '' END AS request_id
        FROM users u
        LEFT JOIN community_presence p ON p.user_id = u.id
        LEFT JOIN community_friendships f
          ON (f.requester_id = ? AND f.addressee_id = u.id)
          OR (f.requester_id = u.id AND f.addressee_id = ?)
        WHERE u.is_active = 1 AND u.id != ?
          AND (? = '' OR u.display_name LIKE ? OR u.email LIKE ?)
        ORDER BY u.display_name COLLATE NOCASE LIMIT 40
      `).bind(member.id,member.id,member.id,member.id,member.id,member.id,q,"%" + q + "%","%" + q + "%").all();
      return json({ users: rows.results || [] });
    }

    if (path === "/api/community-chat/conversations" && method === "GET") {
      const rows = await env.DB.prepare(`
        SELECT c.id,
          CASE WHEN c.user_one = ? THEN u2.id ELSE u1.id END AS user_id,
          CASE WHEN c.user_one = ? THEN COALESCE(u2.display_name,u2.email) ELSE COALESCE(u1.display_name,u1.email) END AS display_name,
          CASE WHEN c.user_one = ? THEN u2.photo_url ELSE u1.photo_url END AS photo_url,
          c.last_message,c.last_message_at,
          (SELECT COUNT(*) FROM community_messages m WHERE m.conversation_id=c.id AND m.sender_id != ?
            AND m.created_at > COALESCE((SELECT MAX(own.created_at) FROM community_messages own WHERE own.conversation_id=c.id AND own.sender_id=?),'1970-01-01')) AS unread
        FROM community_conversations c
        JOIN users u1 ON u1.id=c.user_one JOIN users u2 ON u2.id=c.user_two
        WHERE c.user_one=? OR c.user_two=?
        ORDER BY c.last_message_at DESC LIMIT 100
      `).bind(member.id,member.id,member.id,member.id,member.id,member.id,member.id).all();
      return json({ conversations: rows.results || [] });
    }

    if (path === "/api/community-chat/conversations" && method === "POST") {
      const data = await body(req);
      const otherId = String(data.user_id || "");
      if (!otherId || otherId === member.id) return json({ error: "সঠিক Member নির্বাচন করুন।" }, 400);
      const other = await env.DB.prepare("SELECT id FROM users WHERE id=? AND is_active=1").bind(otherId).first();
      if (!other) return json({ error: "এই Member পাওয়া যায়নি।" }, 404);
      const one = member.id < otherId ? member.id : otherId;
      const two = member.id < otherId ? otherId : member.id;
      let conversation = await env.DB.prepare("SELECT id FROM community_conversations WHERE user_one=? AND user_two=?").bind(one,two).first();
      if (!conversation) {
        const friendship = await env.DB.prepare("SELECT id FROM community_friendships WHERE status='accepted' AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))").bind(member.id,otherId,otherId,member.id).first();
        if (!friendship) return json({error:"ব্যক্তিগত Chat শুরু করতে আগে Friend Request পাঠিয়ে গ্রহণ করাতে হবে।"},403);
        const id = randomId();
        await env.DB.prepare("INSERT OR IGNORE INTO community_conversations (id,user_one,user_two) VALUES (?,?,?)").bind(id,one,two).run();
        conversation = await env.DB.prepare("SELECT id FROM community_conversations WHERE user_one=? AND user_two=?").bind(one,two).first();
      }
      return json({ conversation });
    }

    if (path === "/api/community-chat/messages" && method === "GET") {
      const id = String(url.searchParams.get("conversation_id") || "");
      if (!await isMember(id)) return json({ error: "এই Chat আপনার জন্য নয়।" }, 403);
      const rows = await env.DB.prepare("SELECT id,sender_id,message,created_at FROM community_messages WHERE conversation_id=? ORDER BY created_at ASC,rowid ASC LIMIT 500").bind(id).all();
      return json({ messages: rows.results || [] });
    }

    if (path === "/api/community-chat/messages" && method === "POST") {
      const data = await body(req);
      const id = String(data.conversation_id || "");
      const message = String(data.message || "").trim();
      if (!await isMember(id)) return json({ error: "এই Chat আপনার জন্য নয়।" }, 403);
      if (!message || message.length > 4000) return json({ error: "মেসেজ ১-৪০০০ অক্ষরের মধ্যে লিখুন।" }, 400);
      const messageId = randomId();
      await env.DB.batch([
        env.DB.prepare("INSERT INTO community_messages (id,conversation_id,sender_id,message) VALUES (?,?,?,?)").bind(messageId,id,member.id,message),
        env.DB.prepare("UPDATE community_conversations SET last_message=?,last_message_at=CURRENT_TIMESTAMP WHERE id=?").bind(message.slice(0,300),id)
      ]);
      const conversation = await env.DB.prepare("SELECT user_one,user_two FROM community_conversations WHERE id=?").bind(id).first();
      const recipientId = conversation?.user_one === member.id ? conversation?.user_two : conversation?.user_one;
      const senderName = String(member.display_name || member.email || "ReadOn Member");
      if (recipientId && ctx?.waitUntil) {
        ctx.waitUntil(sendUserPush(env, recipientId, {
          type: "chat_message",
          title: "ReadOn-এ নতুন মেসেজ",
          body: senderName + ": " + message.slice(0, 180),
          url: "/kotha?openChat=1&peer=" + encodeURIComponent(member.id),
          tag: "readon-message-" + messageId
        }));
      }
      return json({ ok:true, message:{id:messageId,sender_id:member.id,message} },201);
    }

    if (path === "/api/community-chat/call-history" && (method === "GET" || method === "POST")) {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS community_call_history (call_id TEXT PRIMARY KEY,conversation_id TEXT NOT NULL,caller_id TEXT NOT NULL,receiver_id TEXT NOT NULL,kind TEXT NOT NULL DEFAULT 'audio',status TEXT NOT NULL DEFAULT 'ringing',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
      if(method==="GET"){const cid=String(url.searchParams.get("conversation_id")||"");if(!cid||!await isMember(cid))return json({error:"এই Chat আপনার জন্য নয়।"},403);const rows=await env.DB.prepare("SELECT call_id,caller_id,receiver_id,kind,status,created_at FROM community_call_history WHERE conversation_id=? ORDER BY created_at DESC LIMIT 40").bind(cid).all();return json({calls:rows.results||[]});}
      const data=await body(req),cid=String(data.conversation_id||""),callId=String(data.call_id||"").slice(0,120),action=String(data.action||""),kind=data.kind==="video"?"video":"audio";
      if(!cid||!callId||!await isMember(cid))return json({error:"Call history request অনুমোদিত নয়।"},403);
      const c=await env.DB.prepare("SELECT user_one,user_two FROM community_conversations WHERE id=?").bind(cid).first(),other=c.user_one===member.id?c.user_two:c.user_one;
      if(action==="start")await env.DB.prepare("INSERT OR IGNORE INTO community_call_history (call_id,conversation_id,caller_id,receiver_id,kind,status) VALUES (?,?,?,?,?,'ringing')").bind(callId,cid,member.id,other,kind).run();
      else{const status=action==="answer"?"answered":action==="rejected"?"rejected":action==="missed"?"missed":"ended";await env.DB.prepare("UPDATE community_call_history SET status=?,updated_at=CURRENT_TIMESTAMP WHERE call_id=? AND conversation_id=?").bind(status,callId,cid).run();}
      return json({ok:true});
    }

    if (path === "/api/community-chat/signals" && (method === "GET" || method === "POST")) {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS community_signals (id INTEGER PRIMARY KEY AUTOINCREMENT,conversation_id TEXT NOT NULL,sender_id TEXT NOT NULL,type TEXT NOT NULL,payload TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
      const data = method === "POST" ? await body(req) : {};
      const id = String(method === "GET" ? url.searchParams.get("conversation_id") || "" : data.conversation_id || "");
      if (method === "GET") {
        const after = Math.max(0,Number(url.searchParams.get("after")||0));
        if (id && !await isMember(id)) return json({ error: "এই Chat আপনার জন্য নয়।" },403);
        const rows = id
          ? await env.DB.prepare("SELECT id,conversation_id,sender_id,type,payload FROM community_signals WHERE conversation_id=? AND id>? AND sender_id!=? AND (type != 'offer' OR created_at >= datetime('now','-90 seconds')) ORDER BY id LIMIT 100").bind(id,after,member.id).all()
          : await env.DB.prepare(`
              SELECT s.id,s.conversation_id,s.sender_id,s.type,s.payload,
                CASE WHEN c.user_one=? THEN u2.id ELSE u1.id END AS peer_id,
                CASE WHEN c.user_one=? THEN COALESCE(u2.display_name,u2.email) ELSE COALESCE(u1.display_name,u1.email) END AS peer_name,
                CASE WHEN c.user_one=? THEN u2.photo_url ELSE u1.photo_url END AS peer_photo
              FROM community_signals s
              JOIN community_conversations c ON c.id=s.conversation_id
              JOIN users u1 ON u1.id=c.user_one JOIN users u2 ON u2.id=c.user_two
              WHERE (c.user_one=? OR c.user_two=?) AND s.id>? AND s.sender_id!=? AND (s.type != 'offer' OR s.created_at >= datetime('now','-90 seconds'))
              ORDER BY s.id LIMIT 100
            `).bind(member.id,member.id,member.id,member.id,member.id,after,member.id).all();
        return json({signals:(rows.results||[]).map(x=>({...x,payload:JSON.parse(x.payload||"{}")}))});
      }
      if (!await isMember(id)) return json({ error: "এই Chat আপনার জন্য নয়।" },403);
      const type=String(data.type||"");
      if (!["offer","answer","ice","hangup"].includes(type)) return json({error:"Invalid call signal"},400);
      const payload=JSON.stringify(data.payload||{});
      if(payload.length>120000)return json({error:"Call signal too large"},413);
      const result=await env.DB.prepare("INSERT INTO community_signals (conversation_id,sender_id,type,payload) VALUES (?,?,?,?)").bind(id,member.id,type,payload).run();
       if (type === "offer" && ctx?.waitUntil) {
         const conversation = await env.DB.prepare("SELECT user_one,user_two FROM community_conversations WHERE id=?").bind(id).first();
         const recipientId = conversation?.user_one === member.id ? conversation?.user_two : conversation?.user_one;
         const callKind = data.payload?.kind === "video" ? "ভিডিও" : "অডিও";
         const callerName = String(member.display_name || member.email || "ReadOn Member");
         if (recipientId) {
           ctx.waitUntil(sendUserPush(env, recipientId, {
             type: "chat_call",
             title: "ReadOn-এ " + callKind + " কল আসছে",
             body: callerName + " আপনাকে " + callKind + " কল করছেন।",
             url: "/kotha?openChat=1&peer=" + encodeURIComponent(member.id),
             tag: "readon-call-" + id + "-" + (result.meta?.last_row_id || Date.now())
           }));
         }
       }
      return json({ok:true,id:result.meta?.last_row_id||0},201);
    }
  }

  // ReadOn live chat: visitor conversation and Main Admin inbox.
  if (path.startsWith("/api/chat/")) {
    await env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS chat_conversations (
        id TEXT PRIMARY KEY,
        visitor_name TEXT NOT NULL DEFAULT 'Visitor',
        visitor_email TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'open',
        last_message TEXT NOT NULL DEFAULT '',
        last_message_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `).run();
    await env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        sender TEXT NOT NULL CHECK(sender IN ('visitor','admin')),
        message TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `).run();

    const adminChat = path.startsWith("/api/chat/admin/");
    const user = adminChat ? await auth(req, env) : null;
    if (adminChat && (!user || !isMainAdmin(user, env))) {
      return json({ error: "শুধু Main Admin Live Chat পরিচালনা করতে পারবেন।" }, 403);
    }

    if (path === "/api/chat/session" && method === "GET") {
      let id = getCookie(req, "readon_chat");
      if (!/^[0-9a-f-]{36}$/i.test(id)) id = randomId();
      let conversation = await env.DB.prepare("SELECT id,status,visitor_name FROM chat_conversations WHERE id = ?").bind(id).first();
      if (!conversation || conversation.status === "closed") {
        id = randomId();
        await env.DB.prepare("INSERT INTO chat_conversations (id) VALUES (?)").bind(id).run();
        conversation = { id, status: "open", visitor_name: "Visitor" };
      }
      const rows = await env.DB.prepare("SELECT id,sender,message,created_at FROM chat_messages WHERE conversation_id = ? ORDER BY created_at ASC,rowid ASC LIMIT 300").bind(id).all();
      return json({ conversation, messages: rows.results || [] }, 200, {
        "set-cookie": cookie("readon_chat", id, 60 * 60 * 24 * 30)
      });
    }

    if (path === "/api/chat/messages" && method === "POST") {
      const id = getCookie(req, "readon_chat");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Chat session পাওয়া যায়নি। পেজ Reload করুন।" }, 400);
      const data = await body(req);
      const message = String(data.message || "").trim();
      const name = String(data.name || "").trim().slice(0, 80);
      const email = String(data.email || "").trim().slice(0, 160);
      if (!message || message.length > 4000) return json({ error: "মেসেজ ১-৪০০০ অক্ষরের মধ্যে লিখুন।" }, 400);
      const exists = await env.DB.prepare("SELECT id FROM chat_conversations WHERE id = ? AND status != 'closed'").bind(id).first();
      if (!exists) return json({ error: "এই Chat বন্ধ আছে। নতুন Chat শুরু করুন।" }, 409);
      const messageId = randomId();
      await env.DB.batch([
        env.DB.prepare("UPDATE chat_conversations SET visitor_name = CASE WHEN ? != '' THEN ? ELSE visitor_name END, visitor_email = CASE WHEN ? != '' THEN ? ELSE visitor_email END, last_message = ?, last_message_at = CURRENT_TIMESTAMP WHERE id = ?").bind(name,name,email,email,message.slice(0,300),id),
        env.DB.prepare("INSERT INTO chat_messages (id,conversation_id,sender,message) VALUES (?,?, 'visitor', ?)").bind(messageId,id,message)
      ]);
      return json({ ok: true, message: { id: messageId, sender: "visitor", message } }, 201);
    }

    if (path === "/api/chat/admin/conversations" && method === "GET") {
      const rows = await env.DB.prepare("SELECT c.id,c.visitor_name,c.visitor_email,c.status,c.last_message,c.last_message_at,c.created_at,(SELECT COUNT(*) FROM chat_messages m WHERE m.conversation_id=c.id AND m.sender='visitor' AND m.created_at > COALESCE((SELECT MAX(a.created_at) FROM chat_messages a WHERE a.conversation_id=c.id AND a.sender='admin'),'1970-01-01')) AS unread FROM chat_conversations c ORDER BY c.last_message_at DESC LIMIT 100").all();
      return json({ conversations: rows.results || [] });
    }

    if (path === "/api/chat/admin/messages" && method === "GET") {
      const id = String(url.searchParams.get("conversation_id") || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Conversation ID সঠিক নয়।" }, 400);
      const rows = await env.DB.prepare("SELECT id,sender,message,created_at FROM chat_messages WHERE conversation_id = ? ORDER BY created_at ASC,rowid ASC LIMIT 500").bind(id).all();
      return json({ messages: rows.results || [] });
    }

    if (path === "/api/chat/admin/messages" && method === "POST") {
      const data = await body(req);
      const id = String(data.conversation_id || "");
      const message = String(data.message || "").trim();
      if (!/^[0-9a-f-]{36}$/i.test(id) || !message || message.length > 4000) return json({ error: "Conversation অথবা message সঠিক নয়।" }, 400);
      const exists = await env.DB.prepare("SELECT id FROM chat_conversations WHERE id = ?").bind(id).first();
      if (!exists) return json({ error: "Conversation পাওয়া যায়নি।" }, 404);
      const messageId = randomId();
      await env.DB.batch([
        env.DB.prepare("INSERT INTO chat_messages (id,conversation_id,sender,message) VALUES (?,?, 'admin', ?)").bind(messageId,id,message),
        env.DB.prepare("UPDATE chat_conversations SET last_message = ?, last_message_at = CURRENT_TIMESTAMP, status = 'open' WHERE id = ?").bind(message.slice(0,300),id)
      ]);
      return json({ ok: true, message: { id: messageId, sender: "admin", message } }, 201);
    }


    if (path === "/api/chat/signals" && (method === "GET" || method === "POST")) {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS chat_signals (id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id TEXT NOT NULL, sender TEXT NOT NULL, type TEXT NOT NULL, payload TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
      let data = {};
      if (method === "POST") data = await body(req.clone());
      const adminSide = url.searchParams.get("side") === "admin" || data.side === "admin";
      const id = method === "GET" ? String(url.searchParams.get("conversation_id") || "") : String(data.conversation_id || "");
      const visitorId = getCookie(req, "readon_chat");
      const user = adminSide ? await auth(req, env) : null;
      if (adminSide && (!user || !isMainAdmin(user, env))) return json({ error: "শুধু Main Admin call পরিচালনা করতে পারবেন।" }, 403);
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Conversation ID সঠিক নয়।" }, 400);
      const conversation = await env.DB.prepare("SELECT id FROM chat_conversations WHERE id = ?").bind(id).first();
      if (!conversation) return json({ error: "Conversation পাওয়া যায়নি।" }, 404);
      if (!adminSide && visitorId !== id) return json({ error: "Chat session অনুমোদিত নয়।" }, 403);
      if (method === "GET") {
        const after = Math.max(0, Number(url.searchParams.get("after") || 0));
        const rows = await env.DB.prepare("SELECT id,sender,type,payload,created_at FROM chat_signals WHERE conversation_id = ? AND id > ? AND created_at >= datetime('now','-10 minutes') ORDER BY id ASC LIMIT 100").bind(id,after).all();
        return json({ signals: (rows.results || []).filter(x => x.sender !== (adminSide ? "admin" : "visitor")).map(x => ({...x,payload:JSON.parse(x.payload || "{}")})) });
      }
      const callType = String(data.type || "");
      if (!["offer","answer","ice","hangup"].includes(callType)) return json({ error: "Call signal type সঠিক নয়।" }, 400);
      const payload = JSON.stringify(data.payload || {});
      if (payload.length > 120000) return json({ error: "Call signal payload বেশি বড়।" }, 413);
      const sender = adminSide ? "admin" : "visitor";
      const result = await env.DB.prepare("INSERT INTO chat_signals (conversation_id,sender,type,payload) VALUES (?,?,?,?)").bind(id,sender,callType,payload).run();
      return json({ ok: true, id: result.meta?.last_row_id || 0 }, 201);
    }

    if (path === "/api/chat/admin/close" && method === "POST") {
      const data = await body(req);
      const id = String(data.conversation_id || "");
      await env.DB.prepare("UPDATE chat_conversations SET status = 'closed' WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }
  }

  // Public footer content.
  if (path === "/api/site-settings" && method === "GET") {
    await ensureFooterSettingsTable(env);
    const rows = await env.DB.prepare("SELECT setting_key, setting_value FROM site_settings WHERE setting_key LIKE 'footer_%'").all();
    const settings = { ...DEFAULT_FOOTER_SETTINGS };
    for (const row of rows.results || []) {
      settings[row.setting_key.slice(7)] = row.setting_value;
    }
    return json({ ok: true, footer: settings });
  }

  // Health check
  if (path === "/api/health" && method === "GET") {
    await env.DB.prepare("SELECT 1 AS ok").first();
    return json({
      ok: true,
      service: "Knowledge API",
      database: "connected"
    });
  }

  // Public website statistics
  if (path === "/api/public-stats" && method === "GET") {
    const [views, articles] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS n FROM page_views").first(),
      env.DB.prepare(`
        SELECT COUNT(*) AS n
        FROM posts p
        LEFT JOIN users u ON u.id = p.author_id
        WHERE p.status = 'published'
          AND (p.author_id IS NULL OR u.is_active = 1)
      `).first()
    ]);

    return json({
      views: Number(views?.n || 0),
      articles: Number(articles?.n || 0)
    });
  }

  // =====================================
  // PUBLIC REGISTRATION
  // SMS OTP is currently disabled.
  // Admin approval is required.
  // =====================================
  if (path === "/api/register" && method === "POST") {
    await ensureRegistrationTable(env);

    const data = await body(req);
const accountType = String(data.account_type || "writer")
  .trim()
  .toLowerCase();

if (!["writer", "reader", "other"].includes(accountType)) {
  return json({ error: "সঠিক Account Type নির্বাচন করুন।" }, 400);
}
    const fullName = String(data.full_name || data.name || "").trim();
    const fatherName = String(data.father_name || "").trim();
    const address = String(data.address || "").trim();
    const email = String(data.email || "").trim().toLowerCase();
    const phone = String(data.phone || "").trim();
    const password = String(data.password || "");
    const confirmPassword = String(
      data.confirm_password || data.confirmPassword || ""
    );

    if (
      !fullName ||
      !fatherName ||
      !address ||
      !email ||
      !phone ||
      !password ||
      !confirmPassword
    ) {
      return json({
        error: "সবগুলো প্রয়োজনীয় তথ্য পূরণ করুন।"
      }, 400);
    }

    if (fullName.length > 100) {
      return json({ error: "নাম সর্বোচ্চ ১০০ অক্ষরের হতে পারবে।" }, 400);
    }

    if (fatherName.length > 100) {
      return json({ error: "পিতার নাম সর্বোচ্চ ১০০ অক্ষরের হতে পারবে।" }, 400);
    }

    if (address.length > 500) {
      return json({ error: "ঠিকানা সর্বোচ্চ ৫০০ অক্ষরের হতে পারবে।" }, 400);
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) {
      return json({ error: "সঠিক Email Address দিন।" }, 400);
    }

    if (phone.length < 8 || phone.length > 25) {
      return json({ error: "সঠিক Phone Number দিন।" }, 400);
    }

    if (password.length < 10 || password.length > 128) {
      return json({
        error: "Password কমপক্ষে ১০ অক্ষরের হতে হবে।"
      }, 400);
    }

    if (password !== confirmPassword) {
      return json({ error: "Password ও Confirm Password মিলছে না।" }, 400);
    }

    const existingUser = await env.DB.prepare(`
      SELECT id FROM users WHERE lower(email) = ?
    `).bind(email).first();

    if (existingUser) {
      return json({
        error: "এই Email দিয়ে ইতোমধ্যে একটি Account রয়েছে।"
      }, 409);
    }

    const existingRequest = await env.DB.prepare(`
      SELECT id, status
      FROM registration_requests
      WHERE lower(email) = ?
      ORDER BY created_at DESC
      LIMIT 1
    `).bind(email).first();

    if (existingRequest?.status === "pending") {
      return json({
        error: "আপনার Registration Request ইতোমধ্যে জমা হয়েছে। Admin-এর সিদ্ধান্তের জন্য অপেক্ষা করুন।"
      }, 409);
    }

    const id = randomId();
    const storedPassword = await passwordHash(password, randomId());

    await env.DB.prepare(`
      INSERT INTO registration_requests (
        id,
        full_name,
        father_name,
        address,
        email,
        phone,
        password_hash,
        account_type,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
    `).bind(
      id,
      fullName,
      fatherName,
      address,
      email,
      phone,
      storedPassword,
      accountType
    ).run();

    return json({
      ok: true,
      id,
      status: "pending",
      message: "আপনার Registration Request সফলভাবে জমা হয়েছে। ২৪ ঘণ্টার মধ্যে Admin-এর সিদ্ধান্ত জানানো হবে।"
    }, 201);
  }

  // Public Demo Website creation
  if (path === "/api/demo-sites" && method === "POST") {
    const data = await body(req);
    const validated = validateDemo(data);

    if (validated.error) {
      return json({ error: validated.error }, 400);
    }

    const ip = String(req.headers.get("CF-Connecting-IP") || "unknown");
    const ipHash = await digest(ip);

    const recent = await env.DB.prepare(`
      SELECT COUNT(*) AS total
      FROM demo_sites
      WHERE ip_hash = ?
        AND created_at >= datetime('now', '-1 hour')
    `).bind(ipHash).first();

    if (Number(recent?.total || 0) >= 5) {
      return json({
        error: "এক ঘণ্টায় সর্বোচ্চ ৫টি Demo Website তৈরি করা যাবে। পরে আবার চেষ্টা করুন।"
      }, 429);
    }

    const id = randomId();
    const demo = validated.value;

    await env.DB.prepare(`
      INSERT INTO demo_sites (
        id, business_name, category, template,
        data_json, status, ip_hash, expires_at
      )
      VALUES (?, ?, ?, ?, ?, 'active', ?, datetime('now', '+7 days'))
    `).bind(
      id,
      demo.business_name,
      demo.category,
      demo.template,
      demo.data_json,
      ipHash
    ).run();

    const saved = await env.DB.prepare(`
      SELECT id, business_name, category, template,
             data_json, status, created_at, expires_at
      FROM demo_sites
      WHERE id = ?
    `).bind(id).first();

    return json({
      ok: true,
      demo: cleanDemo(saved),
      demo_url: `/demo.html?id=${encodeURIComponent(id)}`,
      message: "Demo Website তৈরি হয়েছে।"
    }, 201);
  }

  // Public Demo Website retrieval
  const demoMatch = path.match(/^\/api\/demo-sites\/([^/]+)$/);

  if (demoMatch && method === "GET") {
    const id = decodeURIComponent(demoMatch[1]);

    const demo = await env.DB.prepare(`
      SELECT id, business_name, category, template,
             data_json, status, created_at, expires_at
      FROM demo_sites
      WHERE id = ?
    `).bind(id).first();

    if (!demo) {
      return json({ error: "Demo Website পাওয়া যায়নি।" }, 404);
    }

    if (
      demo.status !== "active" ||
      !demo.expires_at ||
      new Date(demo.expires_at.replace(" ", "T") + "Z").getTime() <= Date.now()
    ) {
      if (demo.status === "active") {
        await env.DB.prepare(`
          UPDATE demo_sites SET status = 'expired'
          WHERE id = ?
        `).bind(id).run();
      }

      return json({ error: "এই Demo Website-এর মেয়াদ শেষ হয়েছে।" }, 410);
    }

    return json({
      demo: cleanDemo(demo)
    });
  }

  // Public Services List / Main Admin Services List
  if (path === "/api/services" && method === "GET") {
    const showAll = url.searchParams.get("all") === "1";

    if (showAll) {
      const user = await auth(req, env);
      if (!user) return json({ error: "Unauthorized" }, 401);

      if (!isMainAdmin(user, env)) {
        return forbidden("শুধু Main Admin Services পরিচালনা করতে পারবেন।");
      }

      const rows = await env.DB.prepare(`
        SELECT * FROM services
        ORDER BY sort_order ASC, created_at DESC
      `).all();

      return json({ services: (rows.results || []).map(cleanService) });
    }

    const rows = await env.DB.prepare(`
      SELECT * FROM services
      WHERE status = 'published'
      ORDER BY sort_order ASC, created_at DESC
    `).all();

    return json({ services: (rows.results || []).map(cleanService) });
  }

  // Public single Service detail
  const serviceMatch = path.match(/^\/api\/services\/([^/]+)$/);

  if (serviceMatch && method === "GET") {
    const slug = decodeURIComponent(serviceMatch[1]);

    const service = await env.DB.prepare(`
      SELECT * FROM services
      WHERE slug = ? AND status = 'published'
    `).bind(slug).first();

    if (!service) return json({ error: "Service not found" }, 404);
    return json({ service: cleanService(service) });
  }

  // Public Hero Slider
  if (path === "/api/hero-slides" && method === "GET") {
    const rows = await env.DB.prepare(`
      SELECT id, image_url, alt_text, sort_order
      FROM hero_slides
      WHERE active = 1
      ORDER BY sort_order ASC, created_at DESC
    `).all();

    return json(
      { slides: rows.results || [] },
      200,
      { "cache-control": "public, max-age=300, stale-while-revalidate=1800" }
    );
  }

  // Public E-Book library. Published files are downloadable by everyone.
  if (path === "/api/ebooks" && method === "GET") {
    await ensureEbookTable(env);
    const showAll = url.searchParams.get("all") === "1";
    if (showAll) {
      const user = await auth(req, env);
      if (!user) return json({ error: "Unauthorized" }, 401);
      if (!isMainAdmin(user, env)) return forbidden("শুধু Main Admin E-Book পরিচালনা করতে পারবেন।");
    }
    const rows = await env.DB.prepare(`
      SELECT id, title, description, file_name, file_url, file_type, status, created_at
      FROM ebooks
      ${showAll ? "" : "WHERE status = 'published'"}
      ORDER BY created_at DESC
    `).all();
    return json({ ebooks: rows.results || [] });
  }


  // Public writer directory
  if (path === "/api/writers" && method === "GET") {
    const rows = await env.DB.prepare(`
      SELECT
        u.id, u.display_name, u.bio, u.photo_url, u.website_url,
        COUNT(p.id) AS article_count
      FROM users u
      LEFT JOIN posts p
        ON p.author_id = u.id AND p.status = 'published'
      WHERE
        u.is_active = 1
    AND u.account_type = 'writer'
        AND (
          COALESCE(u.display_name, '') != ''
          OR EXISTS (
            SELECT 1 FROM posts x
            WHERE x.author_id = u.id AND x.status = 'published'
          )
        )
      GROUP BY u.id
      ORDER BY article_count DESC, u.created_at ASC
    `).all();

    return json({ writers: (rows.results || []).map(cleanProfile) });
  }

  // Public writer profile
  const writerMatch = path.match(/^\/api\/writers\/([^/]+)$/);

  if (writerMatch && method === "GET") {
    const id = decodeURIComponent(writerMatch[1]);

    const writer = await env.DB.prepare(`
      SELECT
        u.id, u.display_name, u.bio, u.photo_url, u.website_url,
        COUNT(p.id) AS article_count
      FROM users u
      LEFT JOIN posts p
        ON p.author_id = u.id AND p.status = 'published'
      WHERE u.id = ? AND u.is_active = 1 AND u.account_type = 'writer'
      GROUP BY u.id
    `).bind(id).first();

    if (!writer) return json({ error: "Writer not found" }, 404);

    const posts = await env.DB.prepare(`
      ${postSelect}
      WHERE p.author_id = ? AND p.status = 'published'
      ORDER BY p.created_at DESC
    `).bind(id).all();

    return json({
      writer: cleanProfile(writer),
      posts: (posts.results || []).map(cleanPost)
    });
  }

  // First-time Admin Setup
  if (path === "/api/setup" && method === "POST") {
    let setupStage = "checking_database";

    try {
      if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
        return json({ error: "Admin secrets are not configured." }, 500);
      }

      const count = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM users"
      ).first();

      if (Number(count?.n || 0) > 0) {
        return json({ error: "Admin setup has already been completed." }, 403);
      }

      setupStage = "checking_credentials";
      const data = await body(req);
      const email = String(data.email || "").trim().toLowerCase();
      const configuredEmail = String(env.ADMIN_EMAIL).trim().toLowerCase();
      const submittedPassword = String(data.password || "");

      if (
        !email ||
        email !== configuredEmail ||
        submittedPassword !== String(env.ADMIN_PASSWORD)
      ) {
        return json({
          error: "Credentials do not match the configured admin credentials."
        }, 401);
      }

      setupStage = "generating_password_hash";
      const id = randomId();
      const stored = await passwordHash(submittedPassword, randomId());

      setupStage = "creating_admin";
      await env.DB.prepare(`
        INSERT INTO users (id, email, password_hash, role)
        VALUES (?, ?, ?, 'admin')
      `).bind(id, email, stored).run();

      return json({
        ok: true,
        message: "Admin account created. You can now sign in."
      });

    } catch (error) {
      console.error("ADMIN SETUP ERROR", {
        stage: setupStage,
        message: String(error)
      });

      return json({
        error: "Admin setup failed. Check Worker logs for the exact error."
      }, 500);
    }
  }

  // Google registration: verified identity, selected account type, pending Main Admin approval.
  if (path === "/api/auth/google/register" && method === "POST") {
    await ensureAccountTypeSchema(env);
    const data = await body(req);
    const credential = String(data.credential || "").trim();
    const accountType = String(data.account_type || "").trim().toLowerCase();
    const fullName = String(data.full_name || "").trim();
    const fatherName = String(data.father_name || "").trim();
    const address = String(data.address || "").trim();
    const phone = String(data.phone || "").trim();
    if (!credential || credential.length > 10000) return json({ error: "Google credential পাওয়া যায়নি।" }, 400);
    if (!["reader", "writer", "other"].includes(accountType)) return json({ error: "সঠিক Account Type নির্বাচন করুন।" }, 400);
    if (!fullName || fullName.length > 100 || !fatherName || fatherName.length > 100 || !address || address.length > 500 || phone.length < 8 || phone.length > 25) {
      return json({ error: "নাম, পিতার নাম, ঠিকানা ও সঠিক মোবাইল নম্বর দিন।" }, 400);
    }
    let claims;
    try {
      const verifyResponse = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credential));
      if (!verifyResponse.ok) return json({ error: "Google account যাচাই করা যায়নি।" }, 401);
      claims = await verifyResponse.json();
    } catch (error) {
      console.error("GOOGLE REGISTRATION VERIFY ERROR", String(error));
      return json({ error: "Google verification service এখন পাওয়া যাচ্ছে না।" }, 503);
    }
    const validIssuer = claims.iss === "accounts.google.com" || claims.iss === "https://accounts.google.com";
    const validAudience = claims.aud === "953658301028-83d9utv592n0ut2pbq665ead970igfch.apps.googleusercontent.com";
    const validExpiry = Number(claims.exp || 0) * 1000 > Date.now();
    const verifiedEmail = claims.email_verified === true || claims.email_verified === "true";
    const email = String(claims.email || "").trim().toLowerCase();
    if (!validIssuer || !validAudience || !validExpiry || !verifiedEmail || !email || !claims.sub) return json({ error: "Google account verification সঠিক হয়নি।" }, 401);
    const existingUser = await env.DB.prepare("SELECT id FROM users WHERE lower(email) = ?").bind(email).first();
    if (existingUser) return json({ error: "এই Google email দিয়ে আগে থেকেই ReadOn account আছে। Login করুন।" }, 409);
    const existingRequest = await env.DB.prepare("SELECT id,status FROM registration_requests WHERE lower(email) = ? ORDER BY created_at DESC LIMIT 1").bind(email).first();
    if (existingRequest?.status === "pending") return json({ error: "আপনার Registration Request আগেই জমা হয়েছে। Admin-এর সিদ্ধান্তের জন্য অপেক্ষা করুন।" }, 409);
    const id = randomId();
    const unusablePasswordHash = await passwordHash(randomId() + randomId(), randomId());
    await env.DB.prepare(`
      INSERT INTO registration_requests (id,full_name,father_name,address,email,phone,password_hash,account_type,status)
      VALUES (?,?,?,?,?,?,?,?,'pending')
    `).bind(id,fullName,fatherName,address,email,phone,unusablePasswordHash,accountType).run();
    return json({ ok:true, id, status:"pending", account_type:accountType, message:"আপনার Google Registration Request জমা হয়েছে। Main Admin অনুমোদনের পর Login করতে পারবেন।" },201);
  }

  // Google Sign-In for existing ReadOn accounts.
  if (path === "/api/auth/google" && method === "POST") {
    const data = await body(req);
    const credential = String(data.credential || "").trim();
    if (!credential || credential.length > 10000) {
      return json({ error: "Google credential পাওয়া যায়নি। আবার চেষ্টা করুন।" }, 400);
    }

    let claims;
    try {
      const verifyResponse = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credential));
      if (!verifyResponse.ok) return json({ error: "Google login যাচাই করা যায়নি। আবার চেষ্টা করুন।" }, 401);
      claims = await verifyResponse.json();
    } catch (error) {
      console.error("GOOGLE TOKEN VERIFY ERROR", String(error));
      return json({ error: "Google verification service এখন পাওয়া যাচ্ছে না।" }, 503);
    }

    const validIssuer = claims.iss === "accounts.google.com" || claims.iss === "https://accounts.google.com";
    const validAudience = claims.aud === "953658301028-83d9utv592n0ut2pbq665ead970igfch.apps.googleusercontent.com";
    const validExpiry = Number(claims.exp || 0) * 1000 > Date.now();
    const verifiedEmail = claims.email_verified === true || claims.email_verified === "true";
    const email = String(claims.email || "").trim().toLowerCase();
    if (!validIssuer || !validAudience || !validExpiry || !verifiedEmail || !email || !claims.sub) {
      return json({ error: "Google account verification সঠিক হয়নি।" }, 401);
    }

    const user = await env.DB.prepare("SELECT * FROM users WHERE lower(email) = ?").bind(email).first();
    if (!user) return json({ error: "এই Google email দিয়ে ReadOn account নেই। আগে ReadOn-এ registration করুন।" }, 404);
    if (Number(user.is_active) !== 1) {
      return json({ error: "আপনার Account বর্তমানে Inactive। Main Admin-এর অনুমোদনের জন্য অপেক্ষা করুন।" }, 403);
    }

    const token = randomId() + randomId();
    const expires = Date.now() + 7 * 86400000;
    await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
      .bind(await digest(token), user.id, expires).run();

    return json({ ok: true, email: user.email, role: user.role, display_name: user.display_name || "", account_type: user.account_type || "reader" }, 200, {
      "set-cookie": cookie("knowledge_session", token, 604800)
    });
  }

  // Login
  if (path === "/api/login" && method === "POST") {
    const data = await body(req);
    const email = String(data.email || "").trim().toLowerCase();
    const password = String(data.password || "");

    const user = await env.DB.prepare(
      "SELECT * FROM users WHERE lower(email) = ?"
    ).bind(email).first();

    if (user && Number(user.is_active) !== 1) {
      return json({
        error: "আপনার Account বর্তমানে Inactive। Main Admin-এর সঙ্গে যোগাযোগ করুন।"
      }, 403);
    }

    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return json({ error: "ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।" }, 401);
    }

    const token = randomId() + randomId();
    const expires = Date.now() + 7 * 86400000;

    await env.DB.prepare(`
      INSERT INTO sessions (token_hash, user_id, expires_at)
      VALUES (?, ?, ?)
    `).bind(await digest(token), user.id, expires).run();

    return json({
      ok: true,
      email: user.email,
      role: user.role,
      display_name: user.display_name || "",
      bio: user.bio || "",
      photo_url: user.photo_url || "",
      website_url: user.website_url || "",
      permissions: getPermissions(user.permissions),
      is_main_admin: isMainAdmin(user, env)
    }, 200, {
      "set-cookie": cookie("knowledge_session", token, 604800)
    });
  }

  // Logout
  if (path === "/api/logout" && method === "POST") {
    const token = getCookie(req, "knowledge_session");

    if (token) {
      await env.DB.prepare(
        "DELETE FROM sessions WHERE token_hash = ?"
      ).bind(await digest(token)).run();
    }

    return json({ ok: true }, 200, {
      "set-cookie": cookie("knowledge_session", "", 0)
    });
  }

  // Current user
  if (path === "/api/me" && method === "GET") {
    const user = await auth(req, env);
    if (!user) return json({ user: null });

    return json({
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        display_name: user.display_name || "",
        bio: user.bio || "",
        photo_url: user.photo_url || "",
        website_url: user.website_url || "",
        account_type: user.account_type || "writer",
        permissions: user.permissions,
        is_main_admin: user.is_main_admin,
        can_edit_profile: can(user, env, "writer_profile_edit")
      }
    });
  }

  // Own writer profile: view and update
  if (path === "/api/profile" && method === "GET") {
    const user = await auth(req, env);
    if (!user) return json({ error: "Unauthorized" }, 401);

    return json({
      profile: cleanProfile(user),
      can_edit_profile: can(user, env, "writer_profile_edit")
    });
  }

  if (path === "/api/profile" && method === "PUT") {
    const user = await auth(req, env);
    if (!user) return json({ error: "Unauthorized" }, 401);

    if (!can(user, env, "writer_profile_edit")) {
      return forbidden("আপনার Writer Profile সম্পাদনার অনুমতি নেই।");
    }

    const data = await body(req);
    const displayName = String(data.display_name || "").trim();
    const bio = String(data.bio || "").trim();
    const photoUrl = String(data.photo_url || "").trim();
    const websiteUrl = String(data.website_url || "").trim();

    if (!displayName || displayName.length > 100) {
      return json({ error: "নাম লিখুন (সর্বোচ্চ ১০০ অক্ষর)।" }, 400);
    }
    if (bio.length > 2000) {
      return json({ error: "Bio সর্বোচ্চ ২০০০ অক্ষরের হতে পারবে।" }, 400);
    }
    if (
      photoUrl.length > 1000 ||
      websiteUrl.length > 1000 ||
      !validHttpUrl(photoUrl) ||
      !validHttpUrl(websiteUrl)
    ) {
      return json({ error: "Photo ও Website URL সঠিক নয়।" }, 400);
    }

    await env.DB.prepare(`
      UPDATE users
      SET display_name = ?,
          bio = ?,
          photo_url = ?,
          website_url = ?
      WHERE id = ?
    `).bind(displayName, bio, photoUrl, websiteUrl, user.id).run();

    return json({
      ok: true,
      message: "Writer Profile আপডেট হয়েছে।"
    });
  }

  // Public posts list / authorized private article list
  if (path === "/api/posts" && method === "GET") {
    await ensureContentSchema(env);
    const user = await auth(req, env);
    const status = url.searchParams.get("status");
    const newsOnly = url.searchParams.get("news") === "1";
    const requestedType = String(url.searchParams.get("content_type") || "").trim().toLowerCase();
    const validType = ["article","news","post","job"].includes(requestedType) ? requestedType : "";
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 150);

    let rows;

    if (user && status === "all") {
      if (
        can(user, env, "article_view_all") ||
        can(user, env, "article_edit_all")
      ) {
        rows = await env.DB.prepare(`
          ${postSelect}
          ORDER BY p.created_at DESC
        `).all();
      } else if (can(user, env, "article_write")) {
        rows = await env.DB.prepare(`
          ${postSelect}
          WHERE p.author_id = ?
          ORDER BY p.created_at DESC
        `).bind(user.id).all();
      } else {
        return forbidden();
      }
    } else {
      rows = await env.DB.prepare(`
        ${postSelect}
        WHERE p.status = 'published'
          ${newsOnly ? "AND p.is_news = 1" : ""}
          AND (p.author_id IS NULL OR u.is_active = 1)
        ORDER BY p.created_at DESC
      `).all();
    }

    let posts = (rows.results || []).map(cleanPost);
    if (validType) posts = posts.filter(p => String(p.post_type || (p.is_news ? "news" : "article")) === validType);

    if (q) {
      const term = q.toLocaleLowerCase();
      posts = posts.filter(p =>
        [
          p.title_bn,
          p.title_en,
          p.category,
          p.author_name,
          p.writer_display_name,
          p.excerpt_bn,
          p.excerpt_en
        ].some(value =>
          String(value || "").toLocaleLowerCase().includes(term)
        )
      );
    }

    if (!(user && status === "all")) {
      const { visitor, fresh } = await getVisitor(req);
      posts = await attachPostReactions(env, posts, visitor);

      return json(
        { posts },
        200,
        {
          "cache-control": "private, max-age=30, stale-while-revalidate=120",
          ...(fresh ? { "set-cookie": cookie("knowledge_visitor", visitor, 31536000) } : {})
        }
      );
    }

    return json({ posts });
  }

  // Public content categories, grouped by Article / News / Post / Job.
  if (path === "/api/content-categories" && method === "GET") {
    await ensureContentSchema(env);
    const rows = await env.DB.prepare(`
      SELECT id, content_type, name
      FROM content_categories
      ORDER BY content_type ASC, name COLLATE NOCASE ASC
    `).all();
    return json({ categories: rows.results || [] });
  }


  // Public website navigation features, including nested sub-features.
  if (path === "/api/navigation-features" && method === "GET") {
    await ensureFooterSettingsTable(env);
    const saved = await env.DB.prepare("SELECT setting_value FROM site_settings WHERE setting_key = ?").bind("navigation_features").first();
    let features = DEFAULT_NAVIGATION_FEATURES;
    if (saved?.setting_value) {
      try { const parsed = JSON.parse(saved.setting_value); if (Array.isArray(parsed)) features = parsed; } catch (_) {}
    }
    return json({ features: features.map(item => ({ ...item, subfeatures: Array.isArray(item.subfeatures) ? item.subfeatures : [] })) });
  }

  // User-submitted public content. Main Admin controls approval and publication.
  if (path === "/api/user-submissions" && method === "GET") {
    const user = await auth(req, env);
    if (!user) return json({ error: "Unauthorized" }, 401);
    await env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS user_submissions (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL, content_type TEXT NOT NULL,
        title TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'সাধারণ',
        image TEXT NOT NULL DEFAULT '', video_url TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
        admin_note TEXT NOT NULL DEFAULT '', post_id TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        reviewed_at TEXT
      )
    `).run();
    const rows = isMainAdmin(user, env)
      ? await env.DB.prepare(`SELECT s.*,u.display_name,u.email FROM user_submissions s JOIN users u ON u.id=s.user_id ORDER BY CASE WHEN s.status='pending' THEN 0 ELSE 1 END,s.created_at DESC LIMIT 300`).all()
      : await env.DB.prepare(`SELECT s.*,p.slug FROM user_submissions s LEFT JOIN posts p ON p.id=s.post_id WHERE s.user_id=? ORDER BY s.created_at DESC LIMIT 100`).bind(user.id).all();
    return json({ submissions: rows.results || [] });
  }

  if (path === "/api/user-submissions/upload-sign" && method === "POST") {
    const user = await auth(req, env);
    if (!user) return json({ error: "Login করে Upload করুন।" }, 401);
    const config = await cloudinaryConfig(env);
    if (!config.ok) return json({ error: "Cloudinary configuration is incomplete.", missing: config.missing }, 500);
    const data = await body(req);
    const resourceType = data.resource_type === "video" ? "video" : "image";
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "knowledge/user-submissions/" + resourceType + "s";
    const params = { folder, timestamp: String(timestamp) };
    const signature = await cloudinarySignature(params, env.CLOUDINARY_API_SECRET);
    return json({
      ok: true, cloud_name: env.CLOUDINARY_CLOUD_NAME, api_key: env.CLOUDINARY_API_KEY,
      timestamp, folder, signature, resource_type: resourceType,
      upload_url: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`
    });
  }

  if (path === "/api/user-submissions" && method === "POST") {
    const user = await auth(req, env);
    if (!user) return json({ error: "Login করে জমা দিন।" }, 401);
    await env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS user_submissions (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL, content_type TEXT NOT NULL,
        title TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'সাধারণ',
        image TEXT NOT NULL DEFAULT '', video_url TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
        admin_note TEXT NOT NULL DEFAULT '', post_id TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        reviewed_at TEXT
      )
    `).run();
    const data = await body(req);
    const contentType = String(data.content_type || '').trim().toLowerCase();
    const title = String(data.title || '').trim().slice(0,180);
    const category = String(data.category || 'সাধারণ').trim().slice(0,80);
    const image = String(data.image || '').trim().slice(0,1000);
    const videoUrl = String(data.video_url || '').trim().slice(0,1000);
    const bodyText = String(data.body || '').trim().slice(0,50000);
    if (!['article','news','post','job'].includes(contentType) || !title || bodyText.length < 20) {
      return json({ error: 'ধরন, শিরোনাম এবং কমপক্ষে ২০ অক্ষরের বিবরণ দিন।' }, 400);
    }
    if (!validHttpUrl(image) || !validHttpUrl(videoUrl)) return json({ error: 'ছবি বা ভিডিওর URL সঠিক নয়।' }, 400);
    const id = randomId();
    await env.DB.prepare(`INSERT INTO user_submissions (id,user_id,content_type,title,category,image,video_url,body) VALUES (?,?,?,?,?,?,?,?)`)
      .bind(id,user.id,contentType,title,category || 'সাধারণ',image,videoUrl,bodyText).run();
    return json({ ok:true,id,status:'pending',message:'আপনার লেখা Main Admin-এর অনুমোদনের জন্য জমা হয়েছে।' },201);
  }

  const userSubmissionReview = path.match(/^\/api\/user-submissions\/([^/]+)\/(approve|reject)$/);
  if (userSubmissionReview && method === "POST") {
    const reviewer = await auth(req, env);
    if (!isMainAdmin(reviewer, env)) return forbidden("শুধু Main Admin জমা দেওয়া কনটেন্ট অনুমোদন করতে পারবেন।");
    await env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS user_submissions (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL, content_type TEXT NOT NULL,
        title TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'সাধারণ',
        image TEXT NOT NULL DEFAULT '', video_url TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
        admin_note TEXT NOT NULL DEFAULT '', post_id TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        reviewed_at TEXT
      )
    `).run();
    const id = decodeURIComponent(userSubmissionReview[1]);
    const item = await env.DB.prepare("SELECT s.*,u.display_name,u.email FROM user_submissions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.status='pending'").bind(id).first();
    if (!item) return json({ error:'Pending submission পাওয়া যায়নি।' },404);
    const data = await body(req);
    const note = String(data.note || '').trim().slice(0,1000);
    if (userSubmissionReview[2] === 'reject') {
      await env.DB.prepare("UPDATE user_submissions SET status='rejected',admin_note=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=?").bind(note,id).run();
      return json({ ok:true,status:'rejected' });
    }
    const slug = (item.title.toLowerCase().trim().replace(/[^\p{L}\p{N}-]+/gu,'-').replace(/^-+|-+$/g,'') || randomId().slice(0,8)) + '-' + randomId().slice(0,5);
    const postId = randomId();
    await env.DB.prepare(`INSERT INTO posts (id,title_bn,title_en,slug,excerpt_bn,excerpt_en,body_bn,body_en,image,author_name,category,tags,status,author_id,is_news,post_type) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(postId,item.title,'',slug,'','',item.body + (item.video_url ? '\n\n[[READON_VIDEO:' + item.video_url + ']]' : ''),item.body + (item.video_url ? '\n\n[[READON_VIDEO:' + item.video_url + ']]' : ''),item.image,item.display_name || item.email || 'ReadOn User',item.category,'','published',item.user_id,item.content_type==='news'?1:0,item.content_type).run();
    await env.DB.prepare("UPDATE user_submissions SET status='approved',admin_note=?,post_id=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=?").bind(note,postId,id).run();
    await createNotification(env,{eventKey:'user-submission:'+id,type:item.content_type==='news'?'news':'article',title:'নতুন কনটেন্ট প্রকাশিত হয়েছে',message:item.title,url:'/article.html?slug='+encodeURIComponent(slug)});
    return json({ ok:true,status:'approved',post_id:postId,slug });
  }

  // Public post reactions
  const reactionMatch = path.match(/^\/api\/posts\/([^/]+)\/reactions$/);

  if (reactionMatch) {
    const slug = decodeURIComponent(reactionMatch[1]);

    const post = await env.DB.prepare(`
      SELECT p.id
      FROM posts p
      LEFT JOIN users u ON u.id = p.author_id
      WHERE p.slug = ?
        AND p.status = 'published'
        AND (p.author_id IS NULL OR u.is_active = 1)
    `).bind(slug).first();

    if (!post) return json({ error: "Post not found" }, 404);

    const { visitor, fresh } = await getVisitor(req);
    const cookieHeaders = fresh
      ? { "set-cookie": cookie("knowledge_visitor", visitor, 31536000) }
      : {};

    if (method === "GET") {
      const result = await getReactionData(env, post.id, visitor);
      return json(result, 200, cookieHeaders);
    }

    if (method === "POST") {
      const data = await body(req);
      const reaction = String(data.reaction || "").trim().toLowerCase();

      if (!REACTION_TYPES.includes(reaction)) {
        return json({ error: "সঠিক Reaction নির্বাচন করুন।" }, 400);
      }

      const existing = await env.DB.prepare(`
        SELECT reaction FROM post_reactions
        WHERE post_id = ? AND visitor_id = ?
      `).bind(post.id, visitor).first();

      let action;

      if (existing?.reaction === reaction) {
        await env.DB.prepare(`
          DELETE FROM post_reactions
          WHERE post_id = ? AND visitor_id = ?
        `).bind(post.id, visitor).run();
        action = "removed";
      } else {
        await env.DB.prepare(`
          INSERT INTO post_reactions (
            id, post_id, visitor_id, reaction
          )
          VALUES (?, ?, ?, ?)
          ON CONFLICT(post_id, visitor_id)
          DO UPDATE SET
            reaction = excluded.reaction,
            created_at = CURRENT_TIMESTAMP
        `).bind(randomId(), post.id, visitor, reaction).run();

        action = existing ? "changed" : "added";
      }

      if (action === "added" || action === "changed") {
        await createNotification(env, {
          eventKey: `reaction:${randomId()}`,
          type: "reaction",
          title: "নতুন Reaction",
          message: `একজন পাঠক আপনার Article-এ ${reaction} Reaction দিয়েছেন।`,
          url: `/article?slug=${encodeURIComponent(slug)}`
        });
      }

      const result = await getReactionData(env, post.id, visitor);
      return json({ ok: true, action, ...result }, 200, cookieHeaders);
    }

    return json({ error: "Method not allowed" }, 405);
  }

  // Public comments and replies
  const commentsMatch = path.match(/^\/api\/posts\/([^/]+)\/comments$/);

  if (commentsMatch && method === "GET") {
    const slug = decodeURIComponent(commentsMatch[1]);

    const post = await env.DB.prepare(`
      SELECT p.id, p.author_id
      FROM posts p
      LEFT JOIN users u ON u.id = p.author_id
      WHERE p.slug = ?
        AND p.status = 'published'
        AND (p.author_id IS NULL OR u.is_active = 1)
    `).bind(slug).first();

    if (!post) return json({ error: "Post not found" }, 404);

    const viewer = await auth(req, env);
    const canReply = Boolean(
      viewer &&
      (
        isMainAdmin(viewer, env) ||
        post.author_id === viewer.id ||
        can(viewer, env, "comment_reply")
      )
    );

    const rows = await env.DB.prepare(`
      SELECT id, name, comment, created_at
      FROM comments
      WHERE post_id = ? AND status = 'approved'
      ORDER BY created_at DESC
      LIMIT 100
    `).bind(post.id).all();

    const replyRows = await env.DB.prepare(`
      SELECT id, comment_id, name, reply, created_at
      FROM comment_replies
      WHERE post_id = ?
      ORDER BY created_at ASC
      LIMIT 500
    `).bind(post.id).all();

    const replyMap = {};
    for (const reply of replyRows.results || []) {
      if (!replyMap[reply.comment_id]) replyMap[reply.comment_id] = [];
      replyMap[reply.comment_id].push({
        id: reply.id,
        name: reply.name,
        reply: reply.reply,
        created_at: reply.created_at
      });
    }

    return json({
      comments: (rows.results || []).map(comment => ({
        ...comment,
        replies: replyMap[comment.id] || [],
        can_reply: canReply
      }))
    });
  }

  // Public reviews and rating summary
  const reviewsMatch = path.match(/^\/api\/posts\/([^/]+)\/reviews$/);

  if (reviewsMatch && method === "GET") {
    const slug = decodeURIComponent(reviewsMatch[1]);

    const post = await env.DB.prepare(`
      SELECT p.id
      FROM posts p
      LEFT JOIN users u ON u.id = p.author_id
      WHERE p.slug = ?
        AND p.status = 'published'
        AND (p.author_id IS NULL OR u.is_active = 1)
    `).bind(slug).first();

    if (!post) return json({ error: "Post not found" }, 404);

    const [summary, rows] = await Promise.all([
      env.DB.prepare(`
        SELECT COALESCE(ROUND(AVG(rating), 1), 0) AS average,
               COUNT(*) AS total
        FROM reviews WHERE post_id = ?
      `).bind(post.id).first(),

      env.DB.prepare(`
        SELECT id, name, rating, review, created_at
        FROM reviews WHERE post_id = ?
        ORDER BY created_at DESC LIMIT 100
      `).bind(post.id).all()
    ]);

    return json({
      average: Number(summary?.average || 0),
      total: Number(summary?.total || 0),
      reviews: rows.results || []
    });
  }

  // Single published post
  if (path.startsWith("/api/posts/") && method === "GET") {
    const slug = decodeURIComponent(path.split("/").pop());
    const row = await getPublishedPost(env, slug);

    if (!row) return json({ error: "Post not found" }, 404);

    await env.DB.prepare(
      "UPDATE posts SET views = views + 1 WHERE id = ?"
    ).bind(row.id).run();

    return json({
      post: cleanPost({
        ...row,
        views: Number(row.views || 0) + 1
      })
    });
  }

  // Visitor tracking
  if (path === "/api/track" && method === "POST") {
    let visitor = getCookie(req, "knowledge_visitor");
    const fresh = !visitor;
    if (!visitor) visitor = randomId();

    const data = await body(req);

    await env.DB.prepare(`
      INSERT INTO page_views (visitor_id, path)
      VALUES (?, ?)
    `).bind(visitor, String(data.path || "/").slice(0, 300)).run();

    return json(
      { ok: true },
      200,
      fresh ? {
        "set-cookie":
          `knowledge_visitor=${visitor}; Secure; SameSite=Lax; Path=/; Max-Age=31536000`
      } : {}
    );
  }

  // Submit a public comment
  const commentSubmitMatch = path.match(/^\/api\/posts\/([^/]+)\/comments$/);

  if (
    (path === "/api/comments" || commentSubmitMatch) &&
    method === "POST"
  ) {
    const data = await body(req);
    const slug = commentSubmitMatch
      ? decodeURIComponent(commentSubmitMatch[1])
      : String(data.slug || "").trim();

    const name = String(data.name || "").trim();
    const comment = String(data.comment || "").trim();

    if (!slug || !name || !comment) {
      return json({ error: "নাম, Article এবং মন্তব্য লিখুন।" }, 400);
    }
    if (name.length > 80 || comment.length > 3000) {
      return json({
        error: "নাম সর্বোচ্চ ৮০ এবং মন্তব্য সর্বোচ্চ ৩০০০ অক্ষরের হতে পারবে।"
      }, 400);
    }

    const post = await env.DB.prepare(`
      SELECT p.id
      FROM posts p
      LEFT JOIN users u ON u.id = p.author_id
      WHERE p.slug = ?
        AND p.status = 'published'
        AND (p.author_id IS NULL OR u.is_active = 1)
    `).bind(slug).first();

    if (!post) return json({ error: "Post not found" }, 404);

    const id = randomId();

    await env.DB.prepare(`
      INSERT INTO comments (id, post_id, name, comment, status)
      VALUES (?, ?, ?, ?, 'approved')
    `).bind(id, post.id, name, comment).run();

    await createNotification(env, {
      eventKey: `comment:${id}`,
      type: "comment",
      title: "নতুন Comment",
      message: `${name}: ${comment}`.slice(0, 500),
      url: `/article?slug=${encodeURIComponent(slug)}#comments`
    });

    return json({
      ok: true,
      id,
      message: "আপনার মন্তব্য প্রকাশিত হয়েছে।"
    }, 201);
  }

  // Submit a public review
  const reviewSubmitMatch = path.match(/^\/api\/posts\/([^/]+)\/reviews$/);

  if (
    (path === "/api/reviews" || reviewSubmitMatch) &&
    method === "POST"
  ) {
    const data = await body(req);
    const slug = reviewSubmitMatch
      ? decodeURIComponent(reviewSubmitMatch[1])
      : String(data.slug || "").trim();

    const name = String(data.name || "").trim();
    const review = String(data.review || "").trim();
    const rating = Number(data.rating);

    if (
      !slug || !name ||
      !Number.isInteger(rating) ||
      rating < 1 || rating > 5
    ) {
      return json({
        error: "নাম, Article এবং ১ থেকে ৫ স্টারের রেটিং দিন।"
      }, 400);
    }

    if (name.length > 80 || review.length > 2000) {
      return json({
        error: "নাম সর্বোচ্চ ৮০ এবং Review সর্বোচ্চ ২০০০ অক্ষরের হতে পারবে।"
      }, 400);
    }

    const post = await env.DB.prepare(`
      SELECT p.id
      FROM posts p
      LEFT JOIN users u ON u.id = p.author_id
      WHERE p.slug = ?
        AND p.status = 'published'
        AND (p.author_id IS NULL OR u.is_active = 1)
    `).bind(slug).first();

    if (!post) return json({ error: "Post not found" }, 404);

    const id = randomId();

    await env.DB.prepare(`
      INSERT INTO reviews (id, post_id, name, rating, review)
      VALUES (?, ?, ?, ?, ?)
    `).bind(id, post.id, name, rating, review).run();

    await createNotification(env, {
      eventKey: `review:${id}`,
      type: "review",
      title: "নতুন Review",
      message: `${name} Article-এ ${rating} স্টার Review দিয়েছেন।`,
      url: `/article?slug=${encodeURIComponent(slug)}`
    });

    const summary = await env.DB.prepare(`
      SELECT ROUND(AVG(rating), 1) AS average, COUNT(*) AS total
      FROM reviews WHERE post_id = ?
    `).bind(post.id).first();

    return json({
      ok: true,
      id,
      average: Number(summary?.average || 0),
      total: Number(summary?.total || 0)
    }, 201);
  }

  // All remaining management API routes require authentication.
  const admin = await auth(req, env);
  if (!admin) return json({ error: "Unauthorized" }, 401);

  // Main Admin / authorised article staff can add a category to a content section.
  if (path === "/api/content-categories" && method === "POST") {
    if (!can(admin, env, "article_write")) return forbidden();
    await ensureContentSchema(env);
    const data = await body(req);
    const contentType = String(data.content_type || "").trim().toLowerCase();
    const name = String(data.name || "").trim().slice(0, 80);
    if (!["article", "news", "post", "job"].includes(contentType) || !name) {
      return json({ error: "সঠিক Section ও Category নাম দিন।" }, 400);
    }
    try {
      const id = randomId();
      await env.DB.prepare("INSERT INTO content_categories (id, content_type, name) VALUES (?, ?, ?)").bind(id, contentType, name).run();
      return json({ ok: true, category: { id, content_type: contentType, name } }, 201);
    } catch (error) {
      return json({ error: "এই Category আগে থেকেই আছে।" }, 409);
    }
  }

  // Main Admin manages only the public website header navigation and its nested links.
  if (path === "/api/navigation-features" && method === "PUT") {
    if (!isMainAdmin(admin, env)) return forbidden("শুধু Main Admin Website Navigation পরিচালনা করতে পারবেন।");
    await ensureFooterSettingsTable(env);
    const data = await body(req);
    if (!Array.isArray(data.features) || data.features.length > 40) return json({ error: "সর্বোচ্চ ৪০টি Header Feature যোগ করা যাবে।" }, 400);
    const features = [];
    const ids = new Set();
    for (const item of data.features) {
      const id = String(item.id || randomId()).trim().slice(0, 80);
      const titleBn = String(item.title_bn || "").trim().slice(0, 100);
      const titleEn = String(item.title_en || "").trim().slice(0, 100);
      const descriptionBn = "";
      const descriptionEn = "";
      const href = String(item.url || "").trim().slice(0, 500);
      const enabled = item.enabled !== false;
      if (!titleBn && !titleEn) return json({ error: "প্রতিটি Main Feature-এর বাংলা অথবা English নাম দিন।" }, 400);
      if (href && (!/^(\/|#|https:\/\/)/i.test(href) || /^\/\//.test(href) || /[\r\n]/.test(href))) return json({ error: "Feature Link সঠিক নয়।" }, 400);
      if (ids.has(id)) return json({ error: "একই Feature ID একাধিকবার ব্যবহার করা যাবে না।" }, 400);
      ids.add(id);
      const rawSubs = Array.isArray(item.subfeatures) ? item.subfeatures : [];
      if (rawSubs.length > 30) return json({ error: "প্রতি Header Feature-এ সর্বোচ্চ ৩০টি Sub-feature যোগ করা যাবে।" }, 400);
      const subIds = new Set();
      const subfeatures = [];
      for (const sub of rawSubs) {
        const subId = String(sub.id || randomId()).trim().slice(0, 80);
        const subBn = String(sub.title_bn || "").trim().slice(0, 100);
        const subEn = String(sub.title_en || "").trim().slice(0, 100);
        const subDescBn = "";
        const subDescEn = "";
        const subUrl = "";
        if (!subBn && !subEn) return json({ error: "প্রতিটি Category অথবা Sub-category-এর বাংলা অথবা English নাম দিন।" }, 400);
        if (subIds.has(subId)) return json({ error: "একই Sub-feature ID একাধিকবার ব্যবহার করা যাবে না।" }, 400);
        subIds.add(subId);
        const rawChildren = Array.isArray(sub.subfeatures) ? sub.subfeatures : [];
        if (rawChildren.length > 30) return json({ error: "প্রতি Category-তে সর্বোচ্চ ৩০টি Sub-category যোগ করা যাবে।" }, 400);
        const children = rawChildren.map(child => ({ id: String(child.id || randomId()).trim().slice(0, 80), title_bn: String(child.title_bn || "").trim().slice(0, 100), title_en: String(child.title_en || "").trim().slice(0, 100), description_bn: "", description_en: "", url: "", enabled: child.enabled !== false }));
        if (children.some(child => !child.title_bn && !child.title_en)) return json({ error: "প্রতিটি Sub-category-এর বাংলা অথবা English নাম দিন।" }, 400);
        subfeatures.push({ id: subId, title_bn: subBn, title_en: subEn, description_bn: subDescBn, description_en: subDescEn, url: subUrl, enabled: sub.enabled !== false, subfeatures: children });
      }
      features.push({ id, title_bn: titleBn, title_en: titleEn, description_bn: descriptionBn, description_en: descriptionEn, url: href, enabled, subfeatures });
    }
    await env.DB.prepare(`
      INSERT INTO site_settings (setting_key, setting_value, updated_at)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = CURRENT_TIMESTAMP
    `).bind("navigation_features", JSON.stringify(features)).run();
    return json({ ok: true, features, message: "Website Header Navigation আপডেট হয়েছে।" });
  }

  // Footer content can only be changed by users with footer_manage permission.
  if (path === "/api/site-settings" && method === "PUT") {
    if (!can(admin, env, "footer_manage")) return forbidden("Footer সম্পাদনার অনুমতি আপনার নেই।");
    await ensureFooterSettingsTable(env);
    const data = await body(req);
    const allowed = ["tagline","description","about_title","about_text","email","phone","address","facebook","youtube","instagram","linkedin","copyright","show_news","show_about","show_contact","show_social"];
    const values = {};
    for (const key of allowed) {
      const value = data[key];
      values[key] = ["show_news","show_about","show_contact","show_social"].includes(key)
        ? (value === true || value === "1" ? "1" : "0")
        : String(value || "").trim().slice(0, key.includes("text") || key === "description" ? 1800 : 500);
    }
    const statements = allowed.map(key => env.DB.prepare(`
      INSERT INTO site_settings (setting_key, setting_value, updated_at)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(setting_key) DO UPDATE SET
        setting_value = excluded.setting_value,
        updated_at = CURRENT_TIMESTAMP
    `).bind("footer_" + key, values[key]));
    await env.DB.batch(statements);
    return json({ ok: true, footer: values, message: "Footer তথ্য সংরক্ষণ হয়েছে।" });
  }

  // MAIN ADMIN: E-BOOK MANAGEMENT
  if (path === "/api/ebooks" && method === "POST") {
    if (!isMainAdmin(admin, env)) return forbidden("শুধু Main Admin E-Book Upload করতে পারবেন।");
    await ensureEbookTable(env);
    const data = await body(req);
    const title = String(data.title || "").trim().slice(0, 180);
    const description = String(data.description || "").trim().slice(0, 2000);
    const fileName = String(data.file_name || "").trim().slice(0, 255);
    const fileUrl = String(data.file_url || "").trim();
    const publicId = String(data.public_id || "").trim().slice(0, 500);
    const fileType = String(data.file_type || "").trim().toLowerCase();
    const status = data.status === "draft" ? "draft" : "published";
    if (!title || !fileName || !fileUrl || !publicId || !["pdf", "doc", "docx"].includes(fileType)) {
      return json({ error: "E-Book title এবং বৈধ PDF/DOC/DOCX file প্রয়োজন।" }, 400);
    }
    if (!/^https:\/\//i.test(fileUrl)) {
      return json({ error: "Uploaded file URL সঠিক নয়।" }, 400);
    }
    const id = crypto.randomUUID();
    await env.DB.prepare(`
      INSERT INTO ebooks (id, title, description, file_name, file_url, public_id, file_type, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(id, title, description, fileName, fileUrl, publicId, fileType, status).run();
    return json({ ok: true, id, message: "E-Book সংরক্ষণ হয়েছে।" }, 201);
  }

  const ebookDeleteMatch = path.match(/^\/api\/ebooks\/([^/]+)$/);
  if (ebookDeleteMatch && method === "DELETE") {
    if (!isMainAdmin(admin, env)) return forbidden("শুধু Main Admin E-Book Delete করতে পারবেন।");
    await ensureEbookTable(env);
    const id = decodeURIComponent(ebookDeleteMatch[1]);
    const result = await env.DB.prepare("DELETE FROM ebooks WHERE id = ?").bind(id).run();
    if (!result.meta?.changes) return json({ error: "E-Book পাওয়া যায়নি।" }, 404);
    return json({ ok: true, message: "E-Book মুছে ফেলা হয়েছে।" });
  }


  // =====================================
  // MAIN ADMIN: REGISTRATION REQUESTS
  // =====================================
  if (
    path === "/api/registration-requests" &&
    method === "GET"
  ) {
    if (!isMainAdmin(admin, env)) {
      return forbidden("শুধু Main Admin Registration Request দেখতে পারবেন।");
    }

    await ensureRegistrationTable(env);

    const rows = await env.DB.prepare(`
      SELECT
        id,
        full_name,
        father_name,
        address,
        email,
        phone,
        account_type,
        status,
        permissions,
        created_at,
        reviewed_at,
        reviewed_by,
        datetime(created_at, '+24 hours') AS response_due_at
      FROM registration_requests
      ORDER BY
        CASE WHEN status = 'pending' THEN 0 ELSE 1 END,
        created_at DESC
    `).all();

    return json({
      requests: (rows.results || []).map(request => ({
        ...request,
        permissions: getPermissions(request.permissions),
        can_approve: request.status === "pending"
      }))
    });
  }

  const registrationApproveMatch = path.match(
    /^\/api\/registration-requests\/([^/]+)\/approve$/
  );

  if (registrationApproveMatch && method === "POST") {
    if (!isMainAdmin(admin, env)) {
      return forbidden("শুধু Main Admin Registration Approve করতে পারবেন।");
    }

    await ensureRegistrationTable(env);

    const id = decodeURIComponent(registrationApproveMatch[1]);
    const request = await env.DB.prepare(`
      SELECT *
      FROM registration_requests
      WHERE id = ? AND status = 'pending'
    `).bind(id).first();

    if (!request) {
      return json({
        error: "Pending Registration Request পাওয়া যায়নি।"
      }, 404);
    }

    const existingUser = await env.DB.prepare(`
      SELECT id FROM users WHERE lower(email) = ?
    `).bind(String(request.email).toLowerCase()).first();

    if (existingUser) {
      return json({
        error: "এই Email দিয়ে ইতোমধ্যে একটি User Account রয়েছে।"
      }, 409);
    }

    const data = await body(req);
    const supplied = data.permissions === undefined
      ? {}
      : data.permissions;

    if (
      !supplied ||
      typeof supplied !== "object" ||
      Array.isArray(supplied)
    ) {
      return json({ error: "Invalid permissions data." }, 400);
    }

    const permissions = {};
    for (const key of PERMISSION_KEYS) {
      if (supplied[key] === true) permissions[key] = true;
    }

    const userId = randomId();

    try {
      await env.DB.batch([
        env.DB.prepare(`
          INSERT INTO users (
  id,
  email,
  password_hash,
  role,
  permissions,
  display_name,
  account_type
)
SELECT ?, email, password_hash, 'editor', ?, full_name, account_type
FROM registration_requests
WHERE id = ? AND status = 'pending'
        `).bind(
          userId,
          JSON.stringify(permissions),
          id
        ),

        env.DB.prepare(`
          UPDATE registration_requests
          SET
            status = 'approved',
            permissions = ?,
            reviewed_at = CURRENT_TIMESTAMP,
            reviewed_by = ?
          WHERE id = ? AND status = 'pending'
        `).bind(
          JSON.stringify(permissions),
          admin.id,
          id
        )
      ]);

      const createdUser = await env.DB.prepare(`
        SELECT id FROM users WHERE id = ?
      `).bind(userId).first();

      if (!createdUser) {
        return json({
          error: "Registration Approve করা যায়নি। Request-এর Status আবার পরীক্ষা করুন।"
        }, 409);
      }

      await createNotification(env, {
        eventKey: `account:${userId}`,
        type: "account",
        title: "নতুন Account",
        message: `${request.full_name} ReadOn-এ যুক্ত হয়েছেন।`,
        url: "/admin.html"
      });

      return json({
        ok: true,
        user_id: userId,
        permissions,
        message: "Registration Approve হয়েছে। User এখন Login করতে পারবেন।"
      });
    } catch (error) {
      console.error("REGISTRATION APPROVE ERROR", String(error));

      return json({
        error: "User Account তৈরি করা যায়নি। Email আগে থেকেই ব্যবহৃত হতে পারে।"
      }, 409);
    }
  }

  const registrationRejectMatch = path.match(
    /^\/api\/registration-requests\/([^/]+)\/reject$/
  );

  if (registrationRejectMatch && method === "POST") {
    if (!isMainAdmin(admin, env)) {
      return forbidden("শুধু Main Admin Registration Reject করতে পারবেন।");
    }

    await ensureRegistrationTable(env);

    const id = decodeURIComponent(registrationRejectMatch[1]);

    const result = await env.DB.prepare(`
      UPDATE registration_requests
      SET
        status = 'rejected',
        reviewed_at = CURRENT_TIMESTAMP,
        reviewed_by = ?
      WHERE id = ? AND status = 'pending'
    `).bind(admin.id, id).run();

    if (!result.meta?.changes) {
      return json({
        error: "Pending Registration Request পাওয়া যায়নি।"
      }, 404);
    }

    return json({
      ok: true,
      message: "Registration Request Reject করা হয়েছে।"
    });
  }

  // Our Services: Create service
  if (path === "/api/services" && method === "POST") {
    if (!isMainAdmin(admin, env)) {
      return forbidden("শুধু Main Admin নতুন Service তৈরি করতে পারবেন।");
    }

    const data = await body(req);
    const validated = validateService(data);
    if (validated.error) return json({ error: validated.error }, 400);

    const service = validated.value;
    const id = randomId();

    try {
      await env.DB.prepare(`
        INSERT INTO services (
          id, title, slug, short_description, description,
          image_url, button_text, button_url, status, sort_order
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        id,
        service.title,
        service.slug,
        service.short_description,
        service.description,
        service.image_url,
        service.button_text,
        service.button_url,
        service.status,
        service.sort_order
      ).run();

      return json({
        ok: true,
        id,
        slug: service.slug,
        message: "Service সফলভাবে তৈরি হয়েছে।"
      }, 201);
    } catch (error) {
      console.error("CREATE SERVICE ERROR", String(error));
      return json({
        error: "এই Service Slug আগে থেকেই আছে অথবা Service তৈরি করা যায়নি।"
      }, 400);
    }
  }

  // Our Services: Update service
  const serviceUpdateMatch = path.match(/^\/api\/services\/([^/]+)$/);

  if (serviceUpdateMatch && method === "PUT") {
    if (!isMainAdmin(admin, env)) {
      return forbidden("শুধু Main Admin Service সম্পাদনা করতে পারবেন।");
    }

    const id = decodeURIComponent(serviceUpdateMatch[1]);
    const existing = await env.DB.prepare(
      "SELECT id FROM services WHERE id = ?"
    ).bind(id).first();

    if (!existing) return json({ error: "Service not found" }, 404);

    const data = await body(req);
    const validated = validateService(data);
    if (validated.error) return json({ error: validated.error }, 400);

    const service = validated.value;

    try {
      await env.DB.prepare(`
        UPDATE services SET
          title = ?, slug = ?, short_description = ?,
          description = ?, image_url = ?, button_text = ?,
          button_url = ?, status = ?, sort_order = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(
        service.title,
        service.slug,
        service.short_description,
        service.description,
        service.image_url,
        service.button_text,
        service.button_url,
        service.status,
        service.sort_order,
        id
      ).run();

      return json({
        ok: true,
        slug: service.slug,
        message: "Service সফলভাবে আপডেট হয়েছে।"
      });
    } catch (error) {
      console.error("UPDATE SERVICE ERROR", String(error));
      return json({
        error: "Service আপডেট করা যায়নি। Slug আগে থেকেই থাকতে পারে।"
      }, 400);
    }
  }

  // Our Services: Delete service
  if (serviceUpdateMatch && method === "DELETE") {
    if (!isMainAdmin(admin, env)) {
      return forbidden("শুধু Main Admin Service Delete করতে পারবেন।");
    }

    const id = decodeURIComponent(serviceUpdateMatch[1]);
    const result = await env.DB.prepare(
      "DELETE FROM services WHERE id = ?"
    ).bind(id).run();

    if (!result.meta?.changes) {
      return json({ error: "Service not found" }, 404);
    }

    return json({
      ok: true,
      message: "Service সফলভাবে Delete হয়েছে।"
    });
  }

  // =====================================
  // ARTICLE IMAGE: CLOUDINARY SIGNATURE
  // Requires article_write permission.
  // =====================================
  if (path === "/api/article-image/sign" && method === "POST") {
    if (!can(admin, env, "article_write")) {
      return forbidden("আপনার Article Image Upload করার অনুমতি নেই।");
    }

    const config = await cloudinaryConfig(env);

    if (!config.ok) {
      return json({
        error: "Cloudinary configuration is incomplete.",
        missing: config.missing
      }, 500);
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "knowledge/articles";
    const params = {
      folder,
      timestamp: String(timestamp)
    };

    const signature = await cloudinarySignature(
      params,
      env.CLOUDINARY_API_SECRET
    );

    return json({
      ok: true,
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      timestamp,
      folder,
      signature,
      upload_url:
        `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`
    });
  }

  // =====================================
  // ARTICLE VIDEO: CLOUDINARY SIGN
  // Requires article_write permission.
  // =====================================
  if (path === "/api/article-video/sign" && method === "POST") {
    if (!can(admin, env, "article_write")) {
      return forbidden("আপনার Article Video Upload করার অনুমতি নেই।");
    }
    const config = await cloudinaryConfig(env);
    if (!config.ok) {
      return json({ error: "Cloudinary configuration is incomplete.", missing: config.missing }, 500);
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "knowledge/articles/videos";
    const params = { folder, timestamp: String(timestamp) };
    const signature = await cloudinarySignature(params, env.CLOUDINARY_API_SECRET);
    return json({
      ok: true,
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      timestamp,
      folder,
      signature,
      upload_url: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/video/upload`
    });
  }

  // =====================================
  // WRITER PROFILE PHOTO: CLOUDINARY SIGN
  // Requires writer_profile_edit permission.
  // =====================================
  if (path === "/api/profile-photo/sign" && method === "POST") {
    if (!can(admin, env, "writer_profile_edit")) {
      return forbidden("আপনার Writer Profile Photo Upload করার অনুমতি নেই।");
    }

    const config = await cloudinaryConfig(env);

    if (!config.ok) {
      return json({
        error: "Cloudinary configuration is incomplete.",
        missing: config.missing
      }, 500);
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "knowledge/writers";
    const params = {
      folder,
      timestamp: String(timestamp)
    };

    const signature = await cloudinarySignature(
      params,
      env.CLOUDINARY_API_SECRET
    );

    return json({
      ok: true,
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      timestamp,
      folder,
      signature,
      upload_url:
        `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`
    });
  }

  // Main Admin: Cloudinary upload signature
  if (path === "/api/hero-slides/sign" && method === "POST") {
    if (!isMainAdmin(admin, env)) {
      return forbidden("শুধু Main Admin Hero Image Upload করতে পারবেন।");
    }

    const config = await cloudinaryConfig(env);
    if (!config.ok) {
      return json({
        error: "Cloudinary configuration is incomplete.",
        missing: config.missing
      }, 500);
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "knowledge/hero";
    const params = { folder, timestamp: String(timestamp) };

    const signature = await cloudinarySignature(
      params,
      env.CLOUDINARY_API_SECRET
    );

    return json({
      ok: true,
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      timestamp,
      folder,
      signature,
      upload_url:
        `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`
    });
  }

  // Main Admin: signed Cloudinary RAW upload for PDF/DOC/DOCX E-Books.
  if (path === "/api/ebooks/sign" && method === "POST") {
    if (!isMainAdmin(admin, env)) return forbidden("শুধু Main Admin E-Book Upload করতে পারবেন।");
    const config = await cloudinaryConfig(env);
    if (!config.ok) {
      return json({ error: "Cloudinary configuration is incomplete.", missing: config.missing }, 500);
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "knowledge/ebooks";
    const params = { folder, timestamp: String(timestamp) };
    const signature = await cloudinarySignature(params, env.CLOUDINARY_API_SECRET);
    return json({
      ok: true,
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      timestamp,
      folder,
      signature,
      upload_url: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/raw/upload`
    });
  }


  // Save uploaded Cloudinary image information
  if (path === "/api/hero-slides" && method === "POST") {
    if (!isMainAdmin(admin, env)) return forbidden();

    const config = await cloudinaryConfig(env);
    if (!config.ok) {
      return json({
        error: "Cloudinary configuration is incomplete.",
        missing: config.missing
      }, 500);
    }

    const data = await body(req);
    const imageUrl = String(data.image_url || "").trim();
    const publicId = String(data.object_key || "").trim();
    const altText = String(data.alt_text || "").trim().slice(0, 200);

    const expectedPrefix =
      `https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/image/upload/`;

    if (
      !imageUrl.startsWith(expectedPrefix) ||
      !publicId ||
      publicId.length > 300
    ) {
      return json({ error: "Invalid Cloudinary image information." }, 400);
    }

    const last = await env.DB.prepare(`
      SELECT COALESCE(MAX(sort_order), -1) AS last_order
      FROM hero_slides
    `).first();

    const id = randomId();

    await env.DB.prepare(`
      INSERT INTO hero_slides (
        id, image_url, object_key, alt_text, sort_order, active
      )
      VALUES (?, ?, ?, ?, ?, 1)
    `).bind(
      id,
      imageUrl,
      publicId,
      altText,
      Number(last?.last_order || 0) + 1
    ).run();

    return json({
      ok: true,
      id,
      message: "Hero Image সফলভাবে সংরক্ষণ হয়েছে।"
    }, 201);
  }

  // Update slider order and active status
  if (path === "/api/hero-slides/order" && method === "PUT") {
    if (!isMainAdmin(admin, env)) return forbidden();

    const data = await body(req);
    const slides = data.slides;

    if (!Array.isArray(slides) || slides.length > 50) {
      return json({ error: "Invalid slider order." }, 400);
    }

    const statements = [];

    for (let i = 0; i < slides.length; i++) {
      const slide = slides[i];
      if (!slide || typeof slide.id !== "string") continue;

      statements.push(env.DB.prepare(`
        UPDATE hero_slides
        SET sort_order = ?, active = ?
        WHERE id = ?
      `).bind(i, slide.active === false ? 0 : 1, slide.id));
    }

    if (statements.length) await env.DB.batch(statements);
    return json({ ok: true });
  }

  // Generate Cloudinary deletion signature
  const heroDeleteSignMatch = path.match(
    /^\/api\/hero-slides\/([^/]+)\/delete-sign$/
  );

  if (heroDeleteSignMatch && method === "POST") {
    if (!isMainAdmin(admin, env)) return forbidden();

    const config = await cloudinaryConfig(env);
    if (!config.ok) {
      return json({
        error: "Cloudinary configuration is incomplete.",
        missing: config.missing
      }, 500);
    }

    const id = decodeURIComponent(heroDeleteSignMatch[1]);
    const slide = await env.DB.prepare(`
      SELECT object_key FROM hero_slides WHERE id = ?
    `).bind(id).first();

    if (!slide) return json({ error: "Hero Image not found." }, 404);

    const timestamp = Math.floor(Date.now() / 1000);
    const params = {
      public_id: slide.object_key,
      timestamp: String(timestamp)
    };

    const signature = await cloudinarySignature(
      params,
      env.CLOUDINARY_API_SECRET
    );

    return json({
      ok: true,
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      public_id: slide.object_key,
      timestamp,
      signature
    });
  }

  // Remove slider record after Cloudinary deletion
  const heroDeleteMatch = path.match(/^\/api\/hero-slides\/([^/]+)$/);

  if (heroDeleteMatch && method === "DELETE") {
    if (!isMainAdmin(admin, env)) return forbidden();

    const id = decodeURIComponent(heroDeleteMatch[1]);

    await env.DB.prepare(
      "DELETE FROM hero_slides WHERE id = ?"
    ).bind(id).run();

    return json({ ok: true });
  }

  // Reply to an approved comment
  const commentReplyMatch = path.match(/^\/api\/comments\/([^/]+)\/replies$/);

  if (commentReplyMatch && method === "POST") {
    const commentId = decodeURIComponent(commentReplyMatch[1]);
    const data = await body(req);
    const reply = String(data.reply || "").trim();

    if (!reply) return json({ error: "Reply লিখুন।" }, 400);
    if (reply.length > 3000) {
      return json({ error: "Reply সর্বোচ্চ ৩০০০ অক্ষরের হতে পারবে।" }, 400);
    }

    const comment = await env.DB.prepare(`
      SELECT
        comments.id,
        comments.post_id,
        comments.status,
        posts.slug,
        posts.status AS post_status,
        posts.author_id,
        posts.author_name,
        post_author.is_active AS author_is_active
      FROM comments
      JOIN posts ON posts.id = comments.post_id
      LEFT JOIN users post_author ON post_author.id = posts.author_id
      WHERE comments.id = ?
    `).bind(commentId).first();

    if (!comment) return json({ error: "Comment not found" }, 404);

    if (
      comment.status !== "approved" ||
      comment.post_status !== "published" ||
      (comment.author_id && Number(comment.author_is_active) !== 1)
    ) {
      return json({ error: "এই Comment-এ Reply দেওয়া যাবে না।" }, 403);
    }

    const isAuthor = comment.author_id === admin.id;
    const isMain = isMainAdmin(admin, env);
    const hasReplyPermission = can(admin, env, "comment_reply");

    if (!isMain && !isAuthor && !hasReplyPermission) {
      return forbidden("আপনার Comment Reply দেওয়ার অনুমতি নেই।");
    }

    let displayName = admin.display_name || admin.email;

    if (isMain && !isAuthor) {
      displayName = "Main Admin";
    } else if (isAuthor && comment.author_name) {
      displayName = comment.author_name;
    }

    const id = randomId();

    await env.DB.prepare(`
      INSERT INTO comment_replies (
        id, comment_id, post_id, user_id, name, reply
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(
      id,
      comment.id,
      comment.post_id,
      admin.id,
      displayName,
      reply
    ).run();

    await createNotification(env, {
      eventKey: `reply:${id}`,
      type: "reply",
      title: "নতুন Comment Reply",
      message: `${displayName}: ${reply}`.slice(0, 500),
      url: `/article?slug=${encodeURIComponent(comment.slug)}#comments`
    });

    return json({
      ok: true,
      id,
      message: "Reply সফলভাবে প্রকাশিত হয়েছে।"
    }, 201);
  }

  // Dashboard statistics
  if (path === "/api/stats" && method === "GET") {
    if (!can(admin, env, "dashboard_view")) return forbidden();

    const [
      posts,
      published,
      views,
      visitors,
      recent,
      pendingComments,
      reviews
    ] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS n FROM posts").first(),
      env.DB.prepare(`
        SELECT COUNT(*) AS n
        FROM posts p
        LEFT JOIN users u ON u.id = p.author_id
        WHERE p.status = 'published'
          AND (p.author_id IS NULL OR u.is_active = 1)
      `).first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM page_views").first(),
      env.DB.prepare("SELECT COUNT(DISTINCT visitor_id) AS n FROM page_views").first(),
      env.DB.prepare(`
        SELECT id, title_bn, slug, views, status, created_at
        FROM posts ORDER BY created_at DESC LIMIT 5
      `).all(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM comments WHERE status = 'pending'").first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM reviews").first()
    ]);

    return json({
      posts: posts.n,
      published: published.n,
      views: views.n,
      visitors: visitors.n,
      pending_comments: pendingComments.n,
      reviews: reviews.n,
      recent: recent.results || []
    });
  }

  // List comments
  if (path === "/api/comments" && method === "GET") {
    if (!can(admin, env, "comments_view")) return forbidden();

    const status = url.searchParams.get("status") || "pending";
    let rows;

    if (status === "all") {
      rows = await env.DB.prepare(`
        SELECT comments.*, posts.title_bn, posts.slug
        FROM comments
        JOIN posts ON posts.id = comments.post_id
        ORDER BY comments.created_at DESC LIMIT 200
      `).all();
    } else {
      rows = await env.DB.prepare(`
        SELECT comments.*, posts.title_bn, posts.slug
        FROM comments
        JOIN posts ON posts.id = comments.post_id
        WHERE comments.status = ?
        ORDER BY comments.created_at DESC LIMIT 200
      `).bind(status === "approved" ? "approved" : "pending").all();
    }

    return json({ comments: rows.results || [] });
  }

  // Approve or reject comment
  const commentActionMatch = path.match(
    /^\/api\/comments\/([^/]+)\/(approve|reject)$/
  );

  if (commentActionMatch && method === "POST") {
    if (!can(admin, env, "comments_moderate")) return forbidden();

    const id = decodeURIComponent(commentActionMatch[1]);
    const status = commentActionMatch[2] === "approve"
      ? "approved"
      : "rejected";

    await env.DB.prepare(`
      UPDATE comments SET status = ? WHERE id = ?
    `).bind(status, id).run();

    return json({ ok: true, status });
  }

  // Delete comment
  const commentDeleteMatch = path.match(/^\/api\/comments\/([^/]+)$/);

  if (commentDeleteMatch && method === "DELETE") {
    if (!can(admin, env, "comments_delete")) return forbidden();

    const id = decodeURIComponent(commentDeleteMatch[1]);
    await env.DB.prepare(
      "DELETE FROM comments WHERE id = ?"
    ).bind(id).run();

    return json({ ok: true });
  }

  // List reviews
  if (path === "/api/reviews" && method === "GET") {
    if (!can(admin, env, "reviews_view")) return forbidden();

    const rows = await env.DB.prepare(`
      SELECT reviews.*, posts.title_bn, posts.slug
      FROM reviews
      JOIN posts ON posts.id = reviews.post_id
      ORDER BY reviews.created_at DESC LIMIT 200
    `).all();

    return json({ reviews: rows.results || [] });
  }

  // Delete review
  const reviewDeleteMatch = path.match(/^\/api\/reviews\/([^/]+)$/);

  if (reviewDeleteMatch && method === "DELETE") {
    if (!can(admin, env, "reviews_delete")) return forbidden();

    const id = decodeURIComponent(reviewDeleteMatch[1]);
    await env.DB.prepare(
      "DELETE FROM reviews WHERE id = ?"
    ).bind(id).run();

    return json({ ok: true });
  }

  // Create post
  if (path === "/api/posts" && method === "POST") {
    if (!can(admin, env, "article_write")) return forbidden();
    await ensureContentSchema(env);

    const p = await body(req);
    const id = randomId();

    const slug = String(
      p.slug || p.title_bn || p.title_en || id
    )
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}-]+/gu, "-")
      .replace(/^-+|-+$/g, "") || id.slice(0, 8);

    const status =
      p.status === "published" && can(admin, env, "article_publish")
        ? "published"
        : "draft";

    try {
      await env.DB.prepare(`
        INSERT INTO posts (
          id, title_bn, title_en, slug,
          excerpt_bn, excerpt_en,
          body_bn, body_en, image,
          author_name, category, tags, status, author_id, is_news, post_type
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        id,
        p.title_bn || "নতুন পোস্ট",
        p.title_en || "",
        slug,
        p.excerpt_bn || "",
        p.excerpt_en || "",
        p.body_bn || "",
        p.body_en || "",
        p.image || "",
        String(p.author_name || admin.display_name || "").trim().slice(0, 100),
        p.category || "সাধারণ",
        p.tags || "",
        status,
        admin.id,
        p.post_type === "news" || p.is_news === 1 || p.is_news === true ? 1 : 0,
        ["article", "news", "post", "job"].includes(String(p.post_type || "")) ? String(p.post_type) : (p.is_news === 1 || p.is_news === true ? "news" : "article")
      ).run();

      if (status === "published") {
        const isNews = p.is_news === 1 || p.is_news === true;
        await createNotification(env, {
          eventKey: `article:${id}`,
          type: isNews ? "news" : "article",
          title: isNews ? "নতুন News প্রকাশিত হয়েছে" : "নতুন Article প্রকাশিত হয়েছে",
          message: String(p.title_bn || p.title_en || (isNews ? "নতুন News" : "নতুন Article")).slice(0, 500),
          url: `/article?slug=${encodeURIComponent(slug)}`
        });
      }

      return json({ ok: true, id, slug, status });
    } catch (error) {
      console.error("CREATE POST ERROR", String(error));
      return json({
        error: "এই slug আগে থেকেই আছে অথবা তথ্য অসম্পূর্ণ।"
      }, 400);
    }
  }

  // Update post
  if (path.startsWith("/api/posts/") && method === "PUT") {
    await ensureContentSchema(env);
    const id = decodeURIComponent(path.split("/").pop());

    const existing = await env.DB.prepare(
      "SELECT id, author_id, status, slug FROM posts WHERE id = ?"
    ).bind(id).first();

    if (!existing) return json({ error: "Post not found" }, 404);

    const ownsPost = existing.author_id === admin.id;
    const canEdit =
      can(admin, env, "article_edit_all") ||
      (ownsPost && can(admin, env, "article_write"));

    if (!canEdit) {
      return forbidden("আপনি শুধু নিজের আর্টিকেল সম্পাদনা করতে পারবেন।");
    }

    const p = await body(req);
    let status = existing.status;

    if (p.status === "published") {
      if (can(admin, env, "article_publish")) status = "published";
    } else if (p.status === "draft") {
      status = "draft";
    }

    try {
      await env.DB.prepare(`
        UPDATE posts SET
          title_bn = ?, title_en = ?, slug = ?,
          excerpt_bn = ?, excerpt_en = ?,
          body_bn = ?, body_en = ?, image = ?,
          author_name = ?, category = ?, tags = ?, is_news = ?, post_type = ?,
          status = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(
        p.title_bn || "",
        p.title_en || "",
        p.slug || "",
        p.excerpt_bn || "",
        p.excerpt_en || "",
        p.body_bn || "",
        p.body_en || "",
        p.image || "",
        String(p.author_name || "").trim().slice(0, 100),
        p.category || "সাধারণ",
        p.tags || "",
        p.post_type === "news" || p.is_news === 1 || p.is_news === true ? 1 : 0,
        ["article", "news", "post", "job"].includes(String(p.post_type || "")) ? String(p.post_type) : (p.is_news === 1 || p.is_news === true ? "news" : "article"),
        status,
        id
      ).run();

      if (existing.status !== "published" && status === "published") {
        await createNotification(env, {
          eventKey: `article:${id}`,
          type: "article",
          title: "নতুন Article প্রকাশিত হয়েছে",
          message: String(p.title_bn || p.title_en || "নতুন Article").slice(0, 500),
          url: `/article?slug=${encodeURIComponent(p.slug || existing.slug || "")}`
        });
      } else if (existing.status === "published" && status === "published") {
        const isNews = p.is_news === 1 || p.is_news === true;
        await createNotification(env, {
          eventKey: `article-update:${id}:${randomId()}`,
          type: isNews ? "news_update" : "article_update",
          title: isNews ? "News আপডেট হয়েছে" : "Article আপডেট হয়েছে",
          message: String(p.title_bn || p.title_en || (isNews ? "একটি News" : "একটি Article")).slice(0, 500) + " — নতুন আপডেট প্রকাশিত হয়েছে।",
          url: `/article?slug=${encodeURIComponent(p.slug || existing.slug || "")}`
        });
      }

      return json({ ok: true, status });
    } catch (error) {
      console.error("UPDATE POST ERROR", String(error));
      return json({
        error: "আর্টিকেল আপডেট করা যায়নি। Slug আগে থেকেই থাকতে পারে।"
      }, 400);
    }
  }

  // Delete post
  if (path.startsWith("/api/posts/") && method === "DELETE") {
    if (!can(admin, env, "article_delete")) return forbidden();

    const id = decodeURIComponent(path.split("/").pop());
    await env.DB.prepare(
      "DELETE FROM posts WHERE id = ?"
    ).bind(id).run();

    return json({ ok: true });
  }

  // List users
  if (path === "/api/users" && method === "GET") {
    if (!can(admin, env, "users_manage")) return forbidden();

    const rows = await env.DB.prepare(`
      SELECT
        id,
        email,
        role,
        permissions,
        created_at,
        display_name,
        bio,
        photo_url,
        website_url,
        is_active
      FROM users
      ORDER BY created_at
    `).all();

    return json({
      users: (rows.results || []).map(user => ({
        ...user,
        permissions: getPermissions(user.permissions),
        is_main_admin: isMainAdmin(user, env)
      }))
    });
  }

  // Create user
  if (path === "/api/users" && method === "POST") {
    if (!can(admin, env, "users_manage")) return forbidden();

    const p = await body(req);
    const email = String(p.email || "").trim().toLowerCase();
    const password = String(p.password || "");

    if (!email || password.length < 10) {
      return json({
        error: "ইমেইল ও কমপক্ষে ১০ অক্ষরের পাসওয়ার্ড দিন।"
      }, 400);
    }

    const role =
      isMainAdmin(admin, env) && p.role === "admin"
        ? "admin"
        : "editor";

    try {
      const stored = await passwordHash(password, randomId());
      const userId = randomId();

      await env.DB.prepare(`
        INSERT INTO users (id, email, password_hash, role)
        VALUES (?, ?, ?, ?)
      `).bind(userId, email, stored, role).run();

      await createNotification(env, {
        eventKey: `account:${userId}`,
        type: "account",
        title: "নতুন Account",
        message: `${email} ReadOn-এ যুক্ত হয়েছেন।`,
        url: "/admin.html"
      });

      return json({ ok: true, user_id: userId });
    } catch (error) {
      console.error("CREATE USER ERROR", String(error));
      return json({
        error: "এই ইমেইলটি আগে থেকেই আছে অথবা User তৈরি করা যায়নি।"
      }, 400);
    }
  }

  // Main Admin only: edit another user's writer profile
  const writerProfileMatch = path.match(
    /^\/api\/users\/([^/]+)\/profile$/
  );

  if (writerProfileMatch && method === "PUT") {
    if (!isMainAdmin(admin, env)) {
      return forbidden(
        "শুধু Main Admin অন্য User-এর Writer Profile পরিবর্তন করতে পারবেন।"
      );
    }

    const targetId = decodeURIComponent(writerProfileMatch[1]);

    const target = await env.DB.prepare(`
      SELECT id, email FROM users WHERE id = ?
    `).bind(targetId).first();

    if (!target) {
      return json({ error: "User not found" }, 404);
    }

    if (isMainAdmin(target, env)) {
      return forbidden(
        "Main Admin-এর Writer Profile এই জায়গা থেকে পরিবর্তন করা যাবে না।"
      );
    }

    const data = await body(req);

    const displayName = String(data.display_name || "").trim();
    const bioText = String(data.bio || "").trim();
    const photoUrl = String(data.photo_url || "").trim();
    const websiteUrl = String(data.website_url || "").trim();

    if (!displayName || displayName.length > 100) {
      return json({
        error: "Display Name দিতে হবে (সর্বোচ্চ ১০০ অক্ষরের)।"
      }, 400);
    }

    if (bioText.length > 2000) {
      return json({
        error: "Bio সর্বোচ্চ ২০০০ অক্ষরের হতে পারবে।"
      }, 400);
    }

    if (
      photoUrl.length > 1000 ||
      websiteUrl.length > 1000 ||
      !validHttpUrl(photoUrl) ||
      !validHttpUrl(websiteUrl)
    ) {
      return json({
        error: "সঠিক Photo URL অথবা Website URL দিন।"
      }, 400);
    }

    await env.DB.prepare(`
      UPDATE users
      SET
        display_name = ?,
        bio = ?,
        photo_url = ?,
        website_url = ?
      WHERE id = ?
    `).bind(
      displayName,
      bioText,
      photoUrl,
      websiteUrl,
      targetId
    ).run();

    return json({
      ok: true,
      message: "Writer Profile আপডেট হয়েছে।"
    });
  }

  // Main Admin only: grant or revoke individual permissions
  const permissionMatch = path.match(/^\/api\/users\/([^/]+)\/permissions$/);

  if (permissionMatch && method === "PUT") {
    if (!isMainAdmin(admin, env)) {
      return forbidden("শুধু Main Admin Permission পরিবর্তন করতে পারবেন।");
    }

    const targetId = decodeURIComponent(permissionMatch[1]);

    const target = await env.DB.prepare(
      "SELECT id, email FROM users WHERE id = ?"
    ).bind(targetId).first();

    if (!target) return json({ error: "User not found" }, 404);

    if (isMainAdmin(target, env)) {
      return forbidden("Main Admin-এর Permission পরিবর্তন করা যাবে না।");
    }

    const data = await body(req);
    const supplied = data.permissions;

    if (
      !supplied ||
      typeof supplied !== "object" ||
      Array.isArray(supplied)
    ) {
      return json({ error: "Invalid permissions data." }, 400);
    }

    const clean = {};
    for (const key of PERMISSION_KEYS) {
      if (supplied[key] === true) clean[key] = true;
    }

    await env.DB.prepare(
      "UPDATE users SET permissions = ? WHERE id = ?"
    ).bind(JSON.stringify(clean), targetId).run();

    return json({ ok: true, permissions: clean });
  }

  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);

    // API ROUTES
    if (url.pathname.startsWith("/api/")) {
      try {
        await ensureAccountTypeSchema(env);
        return await handleApi(req, env, url, ctx);
      } catch (error) {
        console.error("API ERROR", {
          path: url.pathname,
          method: req.method,
          message: String(error),
          stack: error?.stack
        });

        return json({ error: "Server error" }, 500);
      }
    }

    // READON XML SITEMAP — all currently published articles
    if (url.pathname === "/sitemap.xml" && req.method === "GET") {
      try {
        const result = await env.DB.prepare(`
          SELECT p.slug, p.created_at, p.updated_at
          FROM posts p
          LEFT JOIN users u ON u.id = p.author_id
          WHERE p.status = 'published'
            AND (p.author_id IS NULL OR u.is_active = 1)
          ORDER BY p.created_at DESC
        `).all();

        const xmlEscape = value => String(value ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&apos;");

        const entries = [
          { loc: url.origin + "/", lastmod: new Date().toISOString().slice(0, 10) },
          ...(result.results || [])
            .filter(post => post.slug)
            .map(post => {
              const stamp = post.updated_at || post.created_at;
              const date = stamp ? new Date(stamp) : null;
              return {
                loc: url.origin + "/article?slug=" + encodeURIComponent(post.slug),
                lastmod: date && !Number.isNaN(date.getTime())
                  ? date.toISOString().slice(0, 10)
                  : ""
              };
            })
        ];

        const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          entries.map(item =>
            "  <url>\n    <loc>" + xmlEscape(item.loc) + "</loc>" +
            (item.lastmod ? "\n    <lastmod>" + xmlEscape(item.lastmod) + "</lastmod>" : "") +
            "\n  </url>"
          ).join("\n") +
          "\n</urlset>";

        return new Response(xml, {
          status: 200,
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600"
          }
        });
      } catch (error) {
        console.error("SITEMAP ERROR:", String(error));
        return new Response("Sitemap temporarily unavailable", {
          status: 500,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }
    }

    // Static assets are supplied by the ASSETS binding in wrangler.jsonc.
    // Cloudflare's in-editor preview may omit that binding; return a clear
    // configuration response instead of throwing "reading 'fetch'".
    if (!env.ASSETS || typeof env.ASSETS.fetch !== "function") {
      console.error("STATIC ASSETS BINDING MISSING: ASSETS");
      return new Response(
        "Static assets are unavailable because the ASSETS binding is not configured for this Worker deployment.",
        {
          status: 503,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store"
          }
        }
      );
    }

    // SERVER-RENDERED ARTICLE METADATA FOR SEARCH AND SOCIAL CRAWLERS
    // Keep the normal article page and its existing JavaScript behavior unchanged.
    if (
      req.method === "GET" &&
      (url.pathname === "/article" || url.pathname === "/article.html")
    ) {
      const slug = String(url.searchParams.get("slug") || "").trim();

      if (slug) {
        try {
          const post = await getPublishedPost(env, slug);

          if (post) {
            const assetUrl = new URL("/article.html", url.origin);
            const assetResponse = await env.ASSETS.fetch(
              new Request(assetUrl.toString(), req)
            );

            if (assetResponse.ok) {
              let html = await assetResponse.text();

              const escapeHtml = value => String(value ?? "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#39;");

              const plainText = value => String(value ?? "")
                .replace(/<script[\s\S]*?<\/script>/gi, " ")
                .replace(/<style[\s\S]*?<\/style>/gi, " ")
                .replace(/<[^>]*>/g, " ")
                .replace(/&nbsp;/gi, " ")
                .replace(/&amp;/gi, "&")
                .replace(/&lt;/gi, "<")
                .replace(/&gt;/gi, ">")
                .replace(/&quot;/gi, '"')
                .replace(/&#39;/g, "'")
                .replace(/\s+/g, " ")
                .trim();

              const title = plainText(post.title_bn || post.title_en || "ReadOn");
              const description = plainText(
                post.excerpt_bn || post.excerpt_en ||
                post.body_bn || post.body_en || "ReadOn — জ্ঞান, গল্প ও অনুপ্রেরণা।"
              ).slice(0, 160);
              const canonical = url.origin + "/article?slug=" + encodeURIComponent(post.slug);
              let imageUrl = url.origin + "/Favicon.png";

              if (post.image) {
                try {
                  const candidate = new URL(post.image, url.origin);
                  if (candidate.protocol === "https:" || candidate.protocol === "http:") {
                    imageUrl = candidate.href;
                  }
                } catch {}
              }

              const author = plainText(post.writer_display_name || post.author_name || "ReadOn");
              const category = plainText(post.category || "");
              const rawTags = Array.isArray(post.tags)
                ? post.tags.join(", ")
                : String(post.tags || "");
              const keywords = [category, rawTags]
                .filter(Boolean)
                .join(", ")
                .slice(0, 500);

              const replaceMeta = (id, value) => {
                const safe = escapeHtml(value);
                const pattern = new RegExp(
                  '(<meta\\b[^>]*\\bid="' + id + '"[^>]*\\bcontent=")[^"]*(")',
                  "i"
                );
                html = html.replace(pattern, (match, before, after) => before + safe + after);
              };

              html = html.replace(/<title>[\s\S]*?<\/title>/i,
                "<title>" + escapeHtml(title + " | ReadOn") + "</title>");
              html = html.replace(
                /<meta\s+name="description"\s+content="[^"]*"\s*\/?\s*>/i,
                '<meta name="description" content="' + escapeHtml(description) + '">'
              );

              replaceMeta("articleOgTitle", title + " | ReadOn");
              replaceMeta("articleOgDescription", description);
              replaceMeta("articleOgUrl", canonical);
              replaceMeta("articleOgImage", imageUrl);
              replaceMeta("articleTwitterTitle", title + " | ReadOn");
              replaceMeta("articleTwitterDescription", description);
              replaceMeta("articleTwitterImage", imageUrl);

              html = html.replace(
                /(<link\s+rel="canonical"\s+id="articleCanonical"\s+href=")[^"]*(")/i,
                "$1" + escapeHtml(canonical) + "$2"
              );

              const schema = {
                "@context": "https://schema.org",
                "@type": "BlogPosting",
                mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
                headline: title,
                description,
                image: [imageUrl],
                url: canonical,
                inLanguage: "bn-BD",
                publisher: {
                  "@type": "Organization",
                  name: "ReadOn",
                  url: url.origin
                },
                author: { "@type": "Person", name: author }
              };

              if (post.created_at) {
                const published = new Date(post.created_at);
                if (!Number.isNaN(published.getTime())) {
                  schema.datePublished = published.toISOString();
                }
              }

              html = html.replace(
                /(<script\s+type="application\/ld\+json"\s+id="articleStructuredData">)[\s\S]*?(<\/script>)/i,
                "$1" + JSON.stringify(schema).replace(/</g, "\\u003c") + "$2"
              );

              if (keywords) {
                const keywordTag = '<meta name="keywords" content="' +
                  escapeHtml(keywords) + '">';
                if (/<meta\s+name="keywords"/i.test(html)) {
                  html = html.replace(/<meta\s+name="keywords"[^>]*>/i, keywordTag);
                } else {
                  html = html.replace("</head>", keywordTag + "\n</head>");
                }
              }

              const headers = new Headers(assetResponse.headers);
              headers.set("Content-Type", "text/html; charset=utf-8");
              headers.set("Cache-Control", "public, max-age=300, s-maxage=300");
              return enhanceHtmlResponse(new Response(html, {
                status: 200,
                headers
              }));
            }
          }
        } catch (error) {
          console.error("ARTICLE SEO RENDER ERROR:", String(error));
        }
      }
    }


    if (req.method === "GET" && (url.pathname === "/kotha" || url.pathname === "/kotha/")) {
      const kothaUrl = new URL("/kotha.html", url.origin);
      return enhanceHtmlResponse(await env.ASSETS.fetch(new Request(kothaUrl.toString(), req)));
    }

    return enhanceHtmlResponse(await env.ASSETS.fetch(req));
  }
};
