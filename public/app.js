
"use strict";

/* =========================================
   READON — OPTIMIZED FRONTEND
   Existing features and API endpoints preserved
========================================= */

let lang = localStorage.getItem("knowledge_lang") || "bn";
let allPosts = [];

const $ = selector => document.querySelector(selector);

const grid = $("#postsGrid");
const searchInput = $("#searchInput");
const langBtn = $("#langBtn");
const menuBtn = $("#menuBtn");
const nav = document.querySelector(".topbar nav");

/* Safe HTML escaping */
function esc(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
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
      lang === "bn" ? "লেখা খুঁজুন..." : "Search articles...";
  }

  renderPosts(searchInput?.value || "");
}

/* Article rendering */
function renderPosts(query = "") {
  if (!grid) return;

  const q = String(query).trim().toLowerCase();

  const list = q
    ? allPosts.filter(post => {
        const searchable = [
          post.title_bn,
          post.title_en,
          post.category,
          post.excerpt_bn,
          post.excerpt_en
        ].join(" ").toLowerCase();

        return searchable.includes(q);
      })
    : allPosts;

  if (!list.length) {
    grid.innerHTML = `
      <div class="empty-state">
        ${lang === "bn"
          ? "এখনো কোনো লেখা প্রকাশিত হয়নি।"
          : "No articles published yet."}
      </div>
    `;
    return;
  }

  grid.innerHTML = list.map(post => {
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
      ? `<img
          src="${esc(post.image)}"
          alt=""
          loading="lazy"
          decoding="async"
        >`
      : `<i data-lucide="book-open"></i>`;

    return `
      <article class="post-card">
        <div class="post-image">
          ${image}
        </div>

        <div class="post-content">
          <span class="post-category">
            ${esc(post.category)}
          </span>

          <h3>${esc(title || "")}</h3>

          <p>${esc(excerpt)}</p>

          <div class="post-meta">
            <span>${date}</span>
            <span>
              ${Number(post.views) || 0}
              ${lang === "bn" ? "ভিউ" : "views"}
            </span>
          </div>

          <a
            class="read-more"
            href="/article.html?slug=${encodeURIComponent(post.slug || "")}"
          >
            ${lang === "bn" ? "বিস্তারিত পড়ুন" : "Read article"}
            <i data-lucide="arrow-up-right"></i>
          </a>
        </div>
      </article>
    `;
  }).join("");

  if (window.lucide) {
    window.lucide.createIcons({ root: grid });
  }
}

/* Load published articles */
async function load() {
  if (!grid) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch("/api/posts", {
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error("Articles could not be loaded.");
    }

    const data = await response.json();

    allPosts = Array.isArray(data.posts) ? data.posts : [];

    const count = $("#postCount");

    if (count) {
      count.textContent = allPosts.length;
    }

    renderPosts(searchInput?.value || "");

  } catch (error) {
    grid.innerHTML = `
      <div class="empty-state">
        ${error.name === "AbortError"
          ? "লোড হতে বেশি সময় লাগছে। আবার চেষ্টা করুন।"
          : "সার্ভার সংযোগ পাওয়া যায়নি।"}
      </div>
    `;
  } finally {
    clearTimeout(timeout);
  }
}

/* Search */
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
    menuBtn.setAttribute(
      "aria-label",
      isOpen ? "Close menu" : "Open menu"
    );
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

if (year) {
  year.textContent = new Date().getFullYear();
}

/* Page view tracking */
fetch("/api/track", {
  method: "POST",
  headers: {
    "content-type": "application/json"
  },
  body: JSON.stringify({
    path: location.pathname
  }),
  keepalive: true
}).catch(() => {});

/* Initial setup */
setLang(lang);
load();

if (window.lucide) {
  window.lucide.createIcons();
}
