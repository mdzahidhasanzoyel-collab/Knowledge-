
"use strict";

/* =========================================
   READON — FRONTEND
   Search + Writer Profile + Category Filter
   Post Reactions + Existing features preserved
========================================= */

let lang = localStorage.getItem("knowledge_lang") || "bn";
let allPosts = [];
let selectedCategory = "all";
const reactionState = {};

const $ = selector => document.querySelector(selector);

const grid = $("#postsGrid");
const searchInput = $("#searchInput");
const langBtn = $("#langBtn");
const menuBtn = $("#menuBtn");
const nav = document.querySelector(".topbar nav");
const categoryList = $("#categoryList");

// Serve appropriately sized, modern Cloudinary images instead of original uploads.
function optimizeReadOnImage(value, width = 900) {
  const source = String(value || "").trim();
  if (!source) return "";
  try {
    const url = new URL(source, window.location.origin);
    if (url.hostname.endsWith("res.cloudinary.com") && url.pathname.includes("/image/upload/")) {
      url.pathname = url.pathname.replace("/image/upload/", `/image/upload/f_auto,q_auto,w_${Math.max(80, Math.min(2000, Number(width) || 900))},c_limit/`);
    }
    return url.href;
  } catch {
    return source;
  }
}
window.ReadOnImage = optimizeReadOnImage;

const REACTIONS = [
  { id: "like", label: "Like", bn: "লাইক" },
  { id: "love", label: "Love", bn: "ভালোবাসা" },
  { id: "angry", label: "Angry", bn: "রাগ" },
  { id: "smile", label: "Smile", bn: "হাসি" },
  { id: "confusion", label: "Confusion", bn: "বিস্ময়" },
  { id: "dua", label: "Dua", bn: "দোয়া" }
];

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

/* =========================================
   REACTION SVG ARTWORK
   Green hand-drawn style, separate designs
========================================= */

const reactionIcons = {
  like: `
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="M17 21.5 25 8.8c1.2-2 4.2-1.2 4.3 1.1l.3 7.2h8.1c3 0 4.8 2.8 4 5.6l-3.9 13.2a4.8 4.8 0 0 1-4.6 3.5H17z"
        fill="none" stroke="#16845b" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M5 21h9.5v18H5a2 2 0 0 1-2-2V23a2 2 0 0 1 2-2Z"
        fill="none" stroke="#16845b" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M21 25v10M27 23v12M33 23v11"
        fill="none" stroke="#16845b" stroke-width="1.5" stroke-linecap="round" opacity=".65"/>
    </svg>`,

  love: `
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 40S5 28.8 5 16.5C5 8.2 15.2 4.2 22 11.2l2 2.2 2-2.2C32.8 4.2 43 8.2 43 16.5 43 28.8 24 40 24 40Z"
        fill="none" stroke="#16845b" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M12 16c.8-3 3.5-4.5 6.3-3.5"
        fill="none" stroke="#16845b" stroke-width="2" stroke-linecap="round"/>
      <path d="M24 18c-3-3-7-1-7 2 0 3 7 7 7 7s7-4 7-7c0-3-4-5-7-2Z"
        fill="#16845b" opacity=".18"/>
    </svg>`,

  angry: `
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 4.5c10.8 0 19.5 8.7 19.5 19.5S34.8 43.5 24 43.5 4.5 34.8 4.5 24 13.2 4.5 24 4.5Z"
        fill="none" stroke="#16845b" stroke-width="2.8"/>
      <path d="m11.5 16.5 9 3M36.5 16.5l-9 3"
        fill="none" stroke="#16845b" stroke-width="3" stroke-linecap="round"/>
      <path d="M16 23v2M32 23v2"
        stroke="#16845b" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M15 35c3-7 15-7 18 0"
        fill="none" stroke="#16845b" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M19 34h10"
        stroke="#16845b" stroke-width="2" stroke-linecap="round"/>
    </svg>`,

  smile: `
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="19.5"
        fill="none" stroke="#16845b" stroke-width="2.8"/>
      <path d="M15.5 19.5v3M32.5 19.5v3"
        stroke="#16845b" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M13.5 27c2.2 8.5 18.8 11 21 0"
        fill="none" stroke="#16845b" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M18 30c3 2.5 9 2.5 12 0"
        fill="none" stroke="#16845b" stroke-width="1.5" stroke-linecap="round" opacity=".7"/>
    </svg>`,

  confusion: `
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="22" cy="25" r="18.5"
        fill="none" stroke="#16845b" stroke-width="2.8"/>
      <path d="M12.5 17.5c2-2 5-2.5 7.5-1M26 16.5c2.5-1.5 5.5-1 7.5 1"
        fill="none" stroke="#16845b" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="16.5" cy="24" r="1.7" fill="#16845b"/>
      <circle cx="29.5" cy="24" r="1.7" fill="#16845b"/>
      <path d="M18 34c2-2 7-2.5 9.5-.5"
        fill="none" stroke="#16845b" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M34 5c4-1 7 1.5 7 4.5 0 2.5-2 3.7-4 5.2-.8.7-1.2 1.6-1.2 2.8"
        fill="none" stroke="#16845b" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="35.8" cy="22" r="1.4" fill="#16845b"/>
    </svg>`,

  dua: `
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="M10 27c-2-2-2-5 0-7 2-2 4-1 6 1l5 5V12c0-2 1.3-3.5 3-3.5s3 1.5 3 3.5v12l3-4c1.4-1.8 3.2-2 4.5-.7 1.2 1.2 1 3-.1 4.5l-7 11c-1.5 2.3-3.4 3.7-6.5 3.7-4.5 0-7.2-3.4-10.9-11.5Z"
        fill="none" stroke="#16845b" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M26 12V7M20 13l-2-4M31 14l3-4"
        fill="none" stroke="#16845b" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M7 12c-2-2-2-4 0-6M41 12c2-2 2-4 0-6"
        fill="none" stroke="#16845b" stroke-width="2" stroke-linecap="round"/>
    </svg>`
};

/* =========================================
   REACTION STYLES
========================================= */

function injectReactionStyles() {
  if (document.getElementById("readon-reaction-styles")) return;

  const style = document.createElement("style");
  style.id = "readon-reaction-styles";

  style.textContent = `
    .post-card-title{
      display:block;
      margin:0;
      padding:14px 16px 10px;
      color:#17231d;
      font-size:19px;
      line-height:1.45;
      font-weight:700;
    }

    .readon-reactions{
      display:flex;
      flex-wrap:nowrap;
      align-items:center;
      justify-content:space-between;
      gap:5px;
      width:100%;
      margin:13px 0 12px;
      padding-top:11px;
      border-top:1px solid #e8eee9;
      overflow:hidden;
    }

    .readon-reaction{
      display:inline-flex;
      align-items:center;
      justify-content:center;
      gap:3px;
      flex:1 1 0;
      min-width:0;
      min-height:34px;
      padding:4px 2px;
      border:1px solid #e5ebe7;
      border-radius:22px;
      background:#fff;
      color:#16845b;
      font:600 12px/1.2 inherit;
      cursor:pointer;
      transition:background .18s,border-color .18s;
    }

    .readon-reaction:hover{
      background:#f0f8f3;
      border-color:#a9d6bb;
    }

    .readon-reaction svg{
      width:20px;
      height:20px;
      display:block;
      flex:none;
    }

    .readon-reaction.is-selected{
      background:#eaf7ef;
      border-color:#16845b;
      color:#126b49;
    }

    .readon-reaction-count{
      font-size:11px;
      font-weight:700;
      min-width:7px;
      text-align:center;
    }

    .readon-reaction[disabled]{
      opacity:.6;
      cursor:wait;
    }

    .readon-share-button{
      display:inline-flex;align-items:center;justify-content:center;gap:7px;
      margin:10px 0 0 8px;padding:9px 14px;border:1px solid #cfe5d5;
      border-radius:9px;background:#f1f8f3;color:#16845b;font:600 13px inherit;
      cursor:pointer;
    }
    .readon-share-button svg{width:16px;height:16px}
    .readon-share-button:hover{background:#e5f4e9}

    @media(max-width:480px){
      .readon-reactions{
        gap:3px;
      }

      .readon-reaction{
        min-height:32px;
        padding:4px 1px;
        gap:2px;
      }

      .readon-reaction svg{
        width:18px;
        height:18px;
      }

      .readon-reaction-count{
        font-size:10px;
      }

      .post-card-title{
        font-size:18px;
      }
    }
  `;

  document.head.appendChild(style);
}

function emptyReactionCounts() {
  return Object.fromEntries(REACTIONS.map(item => [item.id, 0]));
}

function normaliseReactionData(data = {}) {
  const source = data.counts || data.reactions || data.data?.counts || {};
  const counts = emptyReactionCounts();

  for (const item of REACTIONS) {
    const value = source[item.id];
    counts[item.id] = Math.max(0, Number(
      typeof value === "object" ? value.count : value
    ) || 0);
  }

  return {
    counts,
    myReaction:
      data.my_reaction ||
      data.myReaction ||
      data.data?.my_reaction ||
      null
  };
}

function formatReactionCount(value) {
  return Number(value || 0).toLocaleString(
    lang === "bn" ? "bn-BD" : "en-US"
  );
}

function reactionMarkup(post) {
  const slug = String(post.slug || "");
  const saved = reactionState[slug] || normaliseReactionData({
    counts: post.reactions || {},
    my_reaction: post.my_reaction || null
  });

  reactionState[slug] = saved;

  return `
    <div class="readon-reactions" data-reaction-post="${esc(slug)}"
         aria-label="${lang === "bn" ? "পাঠকের প্রতিক্রিয়া" : "Reader reactions"}">
      ${REACTIONS.map(item => `
        <button
          type="button"
          class="readon-reaction ${saved.myReaction === item.id ? "is-selected" : ""}"
          data-reaction="${item.id}"
          aria-label="${item.label}"
          aria-pressed="${saved.myReaction === item.id}"
          title="${item.label}"
        >
          ${reactionIcons[item.id]}
          <span class="readon-reaction-count" data-count="${item.id}">
            ${formatReactionCount(saved.counts[item.id])}
          </span>
        </button>
      `).join("")}
    </div>
  `;
}

function updateReactionMarkup(slug) {
  const container = grid?.querySelector(
    `[data-reaction-post="${CSS.escape(slug)}"]`
  );

  if (!container) return;

  const state = reactionState[slug];
  if (!state) return;

  container.querySelectorAll("[data-reaction]").forEach(button => {
    const id = button.dataset.reaction;
    const selected = state.myReaction === id;

    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));

    const count = button.querySelector("[data-count]");
    if (count) {
      count.textContent = formatReactionCount(state.counts[id]);
    }
  });
}

async function loadPostReactions(post) {
  if (!post.slug) return;

  const slug = String(post.slug);

  if (post.reactions || post.my_reaction) {
    reactionState[slug] = normaliseReactionData({
      counts: post.reactions || {},
      my_reaction: post.my_reaction || null
    });
    updateReactionMarkup(slug);
    return;
  }

  try {
    const response = await fetch(
      `/api/posts/${encodeURIComponent(slug)}/reactions`,
      {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "Accept": "application/json" }
      }
    );

    if (!response.ok) return;

    const data = await response.json();
    reactionState[slug] = normaliseReactionData(data);
    updateReactionMarkup(slug);

  } catch (error) {
    console.warn("ReadOn reaction loading error:", error);
  }
}

async function submitPostReaction(button) {
  const container = button.closest("[data-reaction-post]");
  if (!container) return;

  const slug = container.dataset.reactionPost;
  const reaction = button.dataset.reaction;

  if (!slug || !REACTIONS.some(item => item.id === reaction)) return;

  const buttons = container.querySelectorAll("[data-reaction]");
  buttons.forEach(item => item.disabled = true);

  try {
    const response = await fetch(
      `/api/posts/${encodeURIComponent(slug)}/reactions`,
      {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({ reaction })
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || data.message || "Reaction could not be saved.");
    }

    reactionState[slug] = normaliseReactionData(data);
    updateReactionMarkup(slug);

  } catch (error) {
    console.error("ReadOn reaction error:", error);
    alert(
      lang === "bn"
        ? "প্রতিক্রিয়া সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"
        : "Could not save your reaction. Please try again."
    );
  } finally {
    buttons.forEach(item => item.disabled = false);
  }
}

/* Language */
function setLang(next) {
  lang = next === "en" ? "en" : "bn";

  try {
    localStorage.setItem("knowledge_lang", lang);
  } catch {}

  document.documentElement.lang = lang;

  document.querySelectorAll("[data-bn][data-en]").forEach(el => {
    el.innerHTML = el.dataset[lang];
  });

  if (langBtn) {
    langBtn.textContent = lang === "bn" ? "English" : "বাংলা";
  }

  if (searchInput) {
    searchInput.placeholder =
      lang === "bn"
        ? "লেখা, ক্যাটাগরি বা লেখক খুঁজুন..."
        : "Search articles, categories or writers...";
  }

  renderPosts(searchInput?.value || "");
}

/* Writer information */
function getWriterName(post) {
  return (
    post.writer_display_name ||
    post.writer_name ||
    post.display_name ||
    post.author_name ||
    post.writer?.display_name ||
    post.writer?.name ||
    post.author?.display_name ||
    post.author?.name ||
    ""
  );
}

function getWriterPhoto(post) {
  return (
    post.writer_photo_url ||
    post.writer?.photo_url ||
    post.author?.photo_url ||
    ""
  );
}

/* Category information */
function getPostCategory(post) {
  return String(post.category || "").trim();
}

function renderCategoryFilters() {
  if (!categoryList) return;

  const categories = [
    ...new Set(
      allPosts
        .map(getPostCategory)
        .filter(Boolean)
    )
  ].sort((a, b) => a.localeCompare(b, lang === "bn" ? "bn" : "en"));

  if (
    selectedCategory !== "all" &&
    !categories.includes(selectedCategory)
  ) {
    selectedCategory = "all";
  }

  const allLabel = lang === "bn" ? "সব লেখা" : "All Articles";

  categoryList.innerHTML = [
    `
      <button
        type="button"
        class="category-chip ${selectedCategory === "all" ? "active" : ""}"
        data-category="all"
        aria-pressed="${selectedCategory === "all"}"
      >
        ${allLabel}
      </button>
    `,
    ...categories.map(category => `
      <button
        type="button"
        class="category-chip ${selectedCategory === category ? "active" : ""}"
        data-category="${esc(category)}"
        aria-pressed="${selectedCategory === category}"
      >
        ${esc(category)}
      </button>
    `)
  ].join("");
}

/* Article search and rendering */
function renderPosts(query = "") {
  if (!grid) return;

  renderCategoryFilters();

  const q = String(query).trim().toLocaleLowerCase();

  const list = allPosts.filter(post => {
    const category = getPostCategory(post);

    const matchesCategory =
      selectedCategory === "all" ||
      category === selectedCategory;

    const searchable = [
      post.title_bn,
      post.title_en,
      post.category,
      post.excerpt_bn,
      post.excerpt_en,
      post.author_name,
      post.writer_display_name,
      post.writer_name,
      post.display_name,
      post.writer_bio,
      post.writer?.display_name,
      post.writer?.name,
      post.author?.display_name,
      post.author?.name
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase();

    const matchesSearch = !q || searchable.includes(q);

    return matchesCategory && matchesSearch;
  });

  if (!list.length) {
    grid.innerHTML = `
      <div class="empty-state">
        ${lang === "bn"
          ? "আপনার খোঁজের সঙ্গে মিলে এমন কোনো লেখা পাওয়া যায়নি।"
          : "No matching articles found."}
      </div>
    `;
    return;
  }

  grid.innerHTML = list.map((post, postIndex) => {
    const title = lang === "bn"
      ? post.title_bn
      : (post.title_en || post.title_bn);

    const excerpt = lang === "bn"
      ? (post.excerpt_bn || "")
      : (post.excerpt_en || post.excerpt_bn || "");

    const date = post.created_at
      ? new Date(post.created_at).toLocaleDateString(
          lang === "bn" ? "bn-BD" : "en-US"
        )
      : "";

    const image = post.image
      ? `<img src="${esc(optimizeReadOnImage(post.image, 900))}" alt="" loading="${postIndex === 0 ? "eager" : "lazy"}" fetchpriority="${postIndex === 0 ? "high" : "low"}" decoding="async">`
      : `<i data-lucide="book-open"></i>`;

    const authorName = getWriterName(post);
    const authorPhoto = getWriterPhoto(post);
    const authorId = post.author_id || "";

    const writerLink = authorId
      ? `/writer.html?id=${encodeURIComponent(authorId)}`
      : "";

    const authorMarkup = authorName
      ? `
        <div class="post-author">
          ${authorPhoto ? `
            <img
              src="${esc(optimizeReadOnImage(authorPhoto, 120))}"
              alt="${esc(authorName)}"
              loading="lazy"
              decoding="async"
              style="width:30px;height:30px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:7px;"
            >
          ` : ""}
          ${lang === "bn" ? "লেখক:" : "By:"}
          ${authorId
            ? `<a href="${esc(writerLink)}" style="font-weight:600;text-decoration:none;">${esc(authorName)}</a>`
            : `<span>${esc(authorName)}</span>`
          }
        </div>
      `
      : "";

    return `
      <article class="post-card">

        <h3 class="post-card-title">${esc(title || "")}</h3>

        <div class="post-image">${image}</div>

        <div class="post-content">
          <span class="post-category">${esc(post.category || "")}</span>

          <p>${esc(excerpt)}</p>

          <div class="post-meta">
            <span>${esc(date)}</span>
            <span>${Number(post.views) || 0} ${lang === "bn" ? "ভিউ" : "views"}</span>
          </div>

          ${reactionMarkup(post)}

          ${authorMarkup}

          <a
            class="read-more"
            href="/article.html?slug=${encodeURIComponent(post.slug || "")}"
          >
            ${lang === "bn" ? "বিস্তারিত পড়ুন" : "Read article"}
            <i data-lucide="arrow-up-right"></i>
          </a>
          <button
            type="button"
            class="readon-share-button"
            data-share-url="/article?slug=${encodeURIComponent(post.slug || "")}" 
            data-share-title="${esc(title || "ReadOn") }"
          >
            <i data-lucide="share-2"></i>
            ${lang === "bn" ? "শেয়ার করুন" : "Share"}
          </button>
        </div>
      </article>
    `;
  }).join("");

  list.forEach(post => loadPostReactions(post));

  if (window.lucide) {
    window.lucide.createIcons({ root: grid });
  }
}

/* Share article */
async function shareReadOnArticle(title, url) {
  const shareUrl = new URL(url, window.location.origin).href;
  const shareTitle = title || "ReadOn";

  if (navigator.share) {
    try {
      await navigator.share({ title: shareTitle, text: shareTitle, url: shareUrl });
      return;
    } catch (error) {
      if (error && error.name === "AbortError") return;
    }
  }

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(shareUrl);
    } else {
      const field = document.createElement("textarea");
      field.value = shareUrl;
      field.setAttribute("readonly", "");
      field.style.position = "absolute";
      field.style.left = "-9999px";
      document.body.appendChild(field);
      field.select();
      const copied = document.execCommand("copy");
      field.remove();
      if (!copied) throw new Error("Copy failed");
    }
    alert(lang === "bn" ? "লেখার লিংক কপি হয়েছে।" : "Article link copied.");
  } catch (error) {
    window.prompt(lang === "bn" ? "লেখার লিংক কপি করুন:" : "Copy article link:", shareUrl);
  }
}

/* Reaction and share click handling */
if (grid) {
  grid.addEventListener("click", event => {
    const shareButton = event.target.closest("[data-share-url]");
    if (shareButton && grid.contains(shareButton)) {
      shareReadOnArticle(shareButton.dataset.shareTitle, shareButton.dataset.shareUrl);
      return;
    }

    const button = event.target.closest("[data-reaction]");
    if (!button || !grid.contains(button)) return;

    submitPostReaction(button);
  });
}

/* Category click handling */
if (categoryList) {
  categoryList.addEventListener("click", event => {
    const button = event.target.closest("[data-category]");

    if (!button || !categoryList.contains(button)) return;

    selectedCategory = button.dataset.category || "all";

    renderPosts(searchInput?.value || "");
  });
}

/* =========================================
   PUBLIC STATISTICS
========================================= */

function findStatCount(data, possibleKeys) {
  if (!data || typeof data !== "object") return null;

  for (const key of possibleKeys) {
    const value = data[key];

    if (
      value !== undefined &&
      value !== null &&
      value !== "" &&
      Number.isFinite(Number(value))
    ) {
      return Number(value);
    }
  }

  const nestedKeys = [
    "stats",
    "data",
    "result",
    "counts",
    "statistics"
  ];

  for (const key of nestedKeys) {
    if (data[key] && typeof data[key] === "object") {
      const result = findStatCount(data[key], possibleKeys);
      if (result !== null) return result;
    }
  }

  return null;
}

function displayStat(selector, value) {
  const element = $(selector);

  if (!element || value === null) return;

  element.textContent = value.toLocaleString(
    lang === "bn" ? "bn-BD" : "en-US"
  );
}

async function loadPublicStats() {
  try {
    const response = await fetch("/api/public-stats", {
      method: "GET",
      cache: "no-store",
      headers: {
        "Accept": "application/json"
      }
    });

    if (!response.ok) {
      throw new Error("Public statistics unavailable");
    }

    const data = await response.json();

    const totalViews = findStatCount(data, [
      "totalViews",
      "total_views",
      "pageViews",
      "page_views",
      "totalPageViews",
      "total_page_views",
      "viewCount",
      "view_count",
      "views"
    ]);

    const totalArticles = findStatCount(data, [
      "totalArticles",
      "total_articles",
      "publishedArticles",
      "published_articles",
      "totalPosts",
      "total_posts",
      "publishedPosts",
      "published_posts",
      "articleCount",
      "article_count",
      "articles",
      "posts"
    ]);

    if (totalViews !== null) {
      displayStat("#publicViews", totalViews);
    }

    if (totalArticles !== null) {
      displayStat("#postCount", totalArticles);
    }

  } catch (error) {
    console.error("ReadOn public statistics error:", error);
  }
}

/* Load articles */
const HOME_CACHE_KEY = "readon_home_posts_v1";
const HOME_CACHE_MAX_AGE = 6 * 60 * 60 * 1000;

function saveHomePostsCache(posts) {
  try {
    const compactPosts = posts.map(post => ({
      id: post.id, title_bn: post.title_bn, title_en: post.title_en,
      slug: post.slug, excerpt_bn: post.excerpt_bn, excerpt_en: post.excerpt_en,
      image: post.image, author_name: post.author_name, author_id: post.author_id,
      writer_display_name: post.writer_display_name, writer_photo_url: post.writer_photo_url,
      category: post.category, tags: post.tags, views: post.views,
      created_at: post.created_at, reactions: post.reactions, my_reaction: post.my_reaction
    }));
    localStorage.setItem(HOME_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), posts: compactPosts }));
  } catch (error) {
    console.warn("ReadOn local article cache unavailable:", error);
  }
}

function readHomePostsCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(HOME_CACHE_KEY) || "null");
    if (!cached || !Array.isArray(cached.posts)) return null;
    if (Date.now() - Number(cached.savedAt || 0) > HOME_CACHE_MAX_AGE) return null;
    return cached.posts;
  } catch {
    return null;
  }
}

async function load() {
  if (!grid) return;

  const cachedPosts = readHomePostsCache();
  if (cachedPosts && cachedPosts.length) {
    allPosts = cachedPosts;
    renderPosts(searchInput?.value || "");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch("/api/posts", {
      signal: controller.signal,
      cache: "default"
    });

    if (!response.ok) {
      throw new Error("Articles could not be loaded.");
    }

    const data = await response.json();
    allPosts = Array.isArray(data.posts) ? data.posts : [];
    saveHomePostsCache(allPosts);

    const count = $("#postCount");
    if (count) {
      count.textContent = allPosts.length.toLocaleString(
        lang === "bn" ? "bn-BD" : "en-US"
      );
    }

    renderPosts(searchInput?.value || "");

  } catch (error) {
    if (!allPosts.length) {
      grid.innerHTML = `
        <div class="empty-state readon-loading-state">
          <span class="readon-loading-mark" aria-hidden="true">ReadOn</span>
          <span>${error.name === "AbortError"
            ? "লোড হতে বেশি সময় লাগছে। আবার চেষ্টা করুন।"
            : "সার্ভার সংযোগ পাওয়া যায়নি।"}
          </span>
        </div>
      `;
    }
  } finally {
    clearTimeout(timeout);
  }
}

/* =========================================
   HERO IMAGE SLIDER
========================================= */

let heroSlides = [];
let heroCurrentIndex = 0;
let heroAutoPlay = null;
let heroAnimating = false;

const heroSlider = $("#heroSlider");
const heroTrack = $("#heroSlidesTrack");
const heroDots = $("#heroSliderDots");
const heroFallback = $("#heroFallbackArt");

function getHeroImageUrl(slide) {
  if (!slide || typeof slide !== "object") return "";

  return (
    slide.image_url ||
    slide.image ||
    slide.url ||
    slide.src ||
    slide.secure_url ||
    ""
  ).toString().trim();
}

function isHeroSlideActive(slide) {
  if (!slide || typeof slide !== "object") return false;

  const value =
    slide.active ??
    slide.is_active ??
    slide.status ??
    slide.enabled;

  if (value === undefined || value === null || value === "") {
    return true;
  }

  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;

  return [
    "1", "true", "active", "enabled", "published", "yes"
  ].includes(String(value).trim().toLowerCase());
}

function validHeroImageUrl(value) {
  if (typeof value !== "string" || !value.trim()) return false;

  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function extractHeroSlides(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== "object") return [];

  if (Array.isArray(data.slides)) return data.slides;
  if (Array.isArray(data.data)) return data.data;
  if (Array.isArray(data.results)) return data.results;
  if (Array.isArray(data.items)) return data.items;

  if (data.data && typeof data.data === "object") {
    return extractHeroSlides(data.data);
  }

  if (data.result && typeof data.result === "object") {
    return extractHeroSlides(data.result);
  }

  return [];
}

function stopHeroAutoPlay() {
  if (heroAutoPlay) {
    clearInterval(heroAutoPlay);
    heroAutoPlay = null;
  }
}

function startHeroAutoPlay() {
  stopHeroAutoPlay();

  if (heroSlides.length <= 1 || document.hidden) return;

  heroAutoPlay = setInterval(() => {
    showHeroSlide(heroCurrentIndex + 1);
  }, 5000);
}

/* Right-to-left slide animation */
function showHeroSlide(index) {
  if (!heroTrack || !heroSlides.length || heroAnimating) return;

  const slides = [...heroTrack.querySelectorAll(".hero-slide")];

  if (slides.length !== heroSlides.length) return;

  const nextIndex = (index + heroSlides.length) % heroSlides.length;

  if (nextIndex === heroCurrentIndex) return;

  const currentSlide = slides[heroCurrentIndex];
  const nextSlide = slides[nextIndex];

  if (!currentSlide || !nextSlide) return;

  heroAnimating = true;

  slides.forEach(slide => {
    slide.classList.remove("active", "hero-enter", "hero-exit");
  });

  nextSlide.classList.add("active", "hero-enter");

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      nextSlide.classList.remove("hero-enter");
      nextSlide.classList.add("hero-visible");

      currentSlide.classList.add("hero-exit");

      setTimeout(() => {
        currentSlide.classList.remove("active", "hero-exit");
        nextSlide.classList.remove("hero-visible");
        nextSlide.classList.add("active");

        heroCurrentIndex = nextIndex;
        heroAnimating = false;

        updateHeroDots();
      }, 750);
    });
  });
}

function updateHeroDots() {
  const dots = heroDots?.querySelectorAll(".hero-slider-dot") || [];

  dots.forEach((dot, index) => {
    dot.classList.toggle("active", index === heroCurrentIndex);
    dot.setAttribute(
      "aria-current",
      index === heroCurrentIndex ? "true" : "false"
    );
  });
}

function renderHeroSlides() {
  if (!heroTrack || !heroSlider) return;

  heroTrack.replaceChildren();

  if (heroDots) heroDots.replaceChildren();

  stopHeroAutoPlay();
  heroAnimating = false;
  heroCurrentIndex = 0;

  if (!heroSlides.length) {
    if (heroFallback) heroFallback.style.display = "none";

    heroSlider.querySelectorAll(".hero-slider-arrow").forEach(button => {
      button.style.display = "none";
    });

    return;
  }

  if (heroFallback) heroFallback.style.display = "none";

  heroSlides.forEach((slide, index) => {
    const imageUrl = getHeroImageUrl(slide);

    const slideElement = document.createElement("div");
    slideElement.className = "hero-slide" + (index === 0 ? " active" : "");

    const image = document.createElement("img");
    image.src = optimizeReadOnImage(imageUrl, 1600);
    image.alt = slide.alt_text || slide.alt || "ReadOn featured image";
    image.loading = index === 0 ? "eager" : "lazy";
    image.fetchPriority = index === 0 ? "high" : "auto";
    image.decoding = "async";

    image.addEventListener("error", () => {
      console.warn("Hero image failed to load:", imageUrl);
      heroSlides = heroSlides.filter(item => item !== slide);
      renderHeroSlides();
    }, { once: true });

    slideElement.appendChild(image);
    heroTrack.appendChild(slideElement);

    if (heroDots) {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "hero-slider-dot" + (index === 0 ? " active" : "");
      dot.setAttribute("aria-label", `Show slide ${index + 1}`);
      dot.setAttribute("aria-current", index === 0 ? "true" : "false");

      dot.addEventListener("click", () => {
        showHeroSlide(index);
        startHeroAutoPlay();
      });

      heroDots.appendChild(dot);
    }
  });

  const showControls = heroSlides.length > 1;

  heroSlider.querySelectorAll(".hero-slider-arrow").forEach(button => {
    button.style.display = showControls ? "" : "none";
  });

  startHeroAutoPlay();
}

async function loadHeroSlides() {
  if (!heroSlider || !heroTrack) return;

  const HERO_CACHE_KEY = "readon_hero_slides_v1";
  try {
    const cached = JSON.parse(localStorage.getItem(HERO_CACHE_KEY) || "null");
    if (cached && Array.isArray(cached.slides) && Date.now() - cached.savedAt < 86400000) {
      heroSlides = cached.slides;
      renderHeroSlides();
    }
  } catch {}

  try {
    const response = await fetch("/api/hero-slides", {
      method: "GET",
      cache: "no-store",
      headers: { "Accept": "application/json" }
    });

    if (!response.ok) {
      throw new Error(`Hero API returned HTTP ${response.status}`);
    }

    const data = await response.json();

    heroSlides = extractHeroSlides(data)
      .filter(slide => {
        const imageUrl = getHeroImageUrl(slide);

        return (
          slide &&
          isHeroSlideActive(slide) &&
          validHeroImageUrl(imageUrl)
        );
      })
      .sort((a, b) => {
        const orderA = Number(a.sort_order ?? a.position ?? a.display_order ?? 0);
        const orderB = Number(b.sort_order ?? b.position ?? b.display_order ?? 0);
        return orderA - orderB;
      });

    try { localStorage.setItem(HERO_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), slides: heroSlides })); } catch {}

    console.log("ReadOn hero slides loaded:", heroSlides.length);
    renderHeroSlides();

  } catch (error) {
    console.error("ReadOn hero slider error:", error);
    heroSlides = [];
    renderHeroSlides();
  }
}

/* Slider controls */
if (heroSlider) {
  const previousButton = $("#heroPrevBtn");
  const nextButton = $("#heroNextBtn");

  if (previousButton) {
    previousButton.addEventListener("click", () => {
      showHeroSlide(heroCurrentIndex - 1);
      startHeroAutoPlay();
    });
  }

  if (nextButton) {
    nextButton.addEventListener("click", () => {
      showHeroSlide(heroCurrentIndex + 1);
      startHeroAutoPlay();
    });
  }

  heroSlider.addEventListener("mouseenter", stopHeroAutoPlay);
  heroSlider.addEventListener("mouseleave", startHeroAutoPlay);
  heroSlider.addEventListener("focusin", stopHeroAutoPlay);
  heroSlider.addEventListener("focusout", startHeroAutoPlay);
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopHeroAutoPlay();
  else startHeroAutoPlay();
});

/* Live Search */
let searchTimer;

if (searchInput) {
  searchInput.addEventListener("input", event => {
    const value = event.target.value;
    clearTimeout(searchTimer);

    searchTimer = setTimeout(() => {
      renderPosts(value);
    }, 100);
  });
}

/* Language button */
if (langBtn) {
  langBtn.addEventListener("click", () => {
    setLang(lang === "bn" ? "en" : "bn");
  });
}

/* Mobile navigation */
if (menuBtn && nav) {
  menuBtn.setAttribute("aria-expanded", "false");

  menuBtn.addEventListener("click", () => {
    const isOpen = nav.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", String(isOpen));
    menuBtn.setAttribute("aria-label", isOpen ? "Close menu" : "Open menu");
  });

  nav.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      nav.classList.remove("open");
      menuBtn.setAttribute("aria-expanded", "false");
      menuBtn.setAttribute("aria-label", "Open menu");
    });
  });
}

/* Footer year */
const year = $("#year");
if (year) year.textContent = new Date().getFullYear();

/* Page view tracking and statistics run independently. */
loadPublicStats();
fetch("/api/track", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ path: location.pathname }),
  keepalive: true
}).catch(error => console.warn("ReadOn page tracking unavailable:", error));

/* PUBLIC E-BOOK LIBRARY — downloads are open to all visitors. */
async function loadEbooks() {
  const grid = document.querySelector("#ebooksGrid");
  if (!grid) return;
  try {
    const response = await fetch("/api/ebooks", { cache: "no-store" });
    if (!response.ok) throw new Error("E-Books could not be loaded.");
    const data = await response.json();
    const books = Array.isArray(data.ebooks) ? data.ebooks : [];
    if (!books.length) {
      grid.innerHTML = '<div class="empty-state">শিগগিরই ই-বুক যুক্ত করা হবে।</div>';
      return;
    }
    grid.innerHTML = books.map(book => `
      <article class="ebook-card">
        <div class="ebook-icon"><i data-lucide="book-open"></i></div>
        <div class="ebook-card-body">
          <span class="ebook-file-type">${esc(String(book.file_type || "file").toUpperCase())}</span>
          <h3>${esc(book.title || "")}</h3>
          <p>${esc(book.description || "")}</p>
          <a class="ebook-download" href="${esc(book.file_url)}" download="${esc(book.file_name || "ebook")}" target="_blank" rel="noopener">
            <i data-lucide="download"></i> ${lang === "bn" ? "ডাউনলোড করুন" : "Download"}
          </a>
        </div>
      </article>
    `).join("");
    if (window.lucide) window.lucide.createIcons({ root: grid });
  } catch (error) {
    grid.innerHTML = '<div class="empty-state">ই-বুক লোড করা যায়নি। পরে আবার চেষ্টা করুন।</div>';
    console.error("ReadOn E-Book load error:", error);
  }
}


/* Initial setup */
injectReactionStyles();
setLang(lang);
load();
loadHeroSlides();
loadEbooks();

if (window.lucide) {
  window.lucide.createIcons();
}


/* VISITOR LIVE CHAT — backed by the ReadOn Worker/D1 chat API. */
(() => {
  const panel = document.querySelector("#readonChatPanel");
  const launcher = document.querySelector("#readonChatLauncher");
  const close = document.querySelector("#readonChatClose");
  const form = document.querySelector("#readonChatForm");
  const input = document.querySelector("#readonChatInput");
  const nameInput = document.querySelector("#readonChatName");
  const messagesNode = document.querySelector("#readonChatMessages");
  const statusNode = document.querySelector("#readonChatStatus");
  const sendButton = document.querySelector("#readonChatSend");
  if (!panel || !launcher || !form || !input || !messagesNode) return;

  let chatOpen = false;
  let chatReady = false;
  let chatBusy = false;
  let chatPoll = null;
  let lastMessageSignature = "";

  function chatStatus(message, error = false) {
    if (!statusNode) return;
    statusNode.textContent = message || "";
    statusNode.classList.toggle("error", Boolean(error));
  }
  function chatEscape(value) {
    return String(value || "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  }
  function chatRender(items) {
    const signature = items.map(item => item.id).join("|");
    if (signature === lastMessageSignature) return;
    const nearBottom = messagesNode.scrollHeight - messagesNode.scrollTop - messagesNode.clientHeight < 90;
    lastMessageSignature = signature;
    messagesNode.innerHTML = items.map(item => {
      const own = item.sender === "visitor";
      const time = item.created_at ? new Date(String(item.created_at).replace(" ", "T") + (String(item.created_at).endsWith("Z") ? "" : "Z")).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : "";
      return '<div class="readon-chat-bubble ' + (own ? "own" : "staff") + '"><p>' + chatEscape(item.message).replace(/\n/g,"<br>") + '</p><time>' + chatEscape(time) + '</time></div>';
    }).join("") || '<p class="readon-chat-empty">আপনার মেসেজ এখানে দেখা যাবে।</p>';
    if (nearBottom || items.length <= 1) messagesNode.scrollTop = messagesNode.scrollHeight;
  }
  async function chatRequest(url, options = {}) {
    const response = await fetch(url, { credentials:"same-origin", cache:"no-store", ...options,
      headers: { "content-type":"application/json", ...(options.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Chat সংযোগ করা যাচ্ছে না।");
    return data;
  }
  async function chatLoad() {
    if (!chatOpen || document.hidden || chatBusy) return;
    chatBusy = true;
    try {
      const data = await chatRequest("/api/chat/session");
      if (data.conversation?.status === "closed") {
        chatStatus("আগের চ্যাটটি বন্ধ হয়েছে। নতুন মেসেজ পাঠালে নতুন চ্যাট শুরু হবে।");
      }
      chatRender(Array.isArray(data.messages) ? data.messages : []);
      chatReady = true;
    } catch (error) {
      chatStatus(error.message, true);
      if (!chatReady) messagesNode.innerHTML = '<p class="readon-chat-error">চ্যাট সংযোগ করা যায়নি। ইন্টারনেট পরীক্ষা করে আবার চেষ্টা করুন।</p>';
    } finally { chatBusy = false; }
  }
  function openChat() {
    chatOpen = true;
    panel.classList.add("open");
    panel.setAttribute("aria-hidden","false");
    launcher.setAttribute("aria-expanded","true");
    launcher.classList.add("active");
    if (!chatReady) chatLoad();
    if (chatPoll) clearInterval(chatPoll);
    chatPoll = setInterval(chatLoad, 3000);
    setTimeout(() => input.focus(), 120);
  }
  function closeChat() {
    chatOpen = false;
    panel.classList.remove("open");
    panel.setAttribute("aria-hidden","true");
    launcher.setAttribute("aria-expanded","false");
    launcher.classList.remove("active");
    if (chatPoll) clearInterval(chatPoll);
    chatPoll = null;
  }
  launcher.addEventListener("click", () => chatOpen ? closeChat() : openChat());
  close?.addEventListener("click", closeChat);
  document.addEventListener("keydown", event => { if (event.key === "Escape" && chatOpen) closeChat(); });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message || chatBusy) return;
    chatBusy = true;
    sendButton.disabled = true;
    chatStatus("পাঠানো হচ্ছে...");
    try {
      await chatRequest("/api/chat/messages", { method:"POST", body:JSON.stringify({ message, name:nameInput?.value.trim() || "" }) });
      input.value = "";
      chatStatus("মেসেজ পাঠানো হয়েছে।");
      lastMessageSignature = "";
      chatBusy = false;
      await chatLoad();
    } catch (error) {
      chatStatus(error.message, true);
    } finally {
      chatBusy = false;
      sendButton.disabled = false;
      input.focus();
    }
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && chatOpen) chatLoad(); });
})();
