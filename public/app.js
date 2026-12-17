
"use strict";

/* =========================================
   READON — FRONTEND
   Search + Writer Profile + Category Filter
   Existing features preserved
========================================= */

let lang = localStorage.getItem("knowledge_lang") || "bn";
let allPosts = [];
let selectedCategory = "all";

const $ = selector => document.querySelector(selector);

const grid = $("#postsGrid");
const searchInput = $("#searchInput");
const langBtn = $("#langBtn");
const menuBtn = $("#menuBtn");
const nav = document.querySelector(".topbar nav");
const categoryList = $("#categoryList");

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
      ? `<img src="${esc(post.image)}" alt="" loading="lazy" decoding="async">`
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
              src="${esc(authorPhoto)}"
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
        <div class="post-image">${image}</div>

        <div class="post-content">
          <span class="post-category">${esc(post.category || "")}</span>

          <h3>${esc(title || "")}</h3>

          <p>${esc(excerpt)}</p>

          <div class="post-meta">
            <span>${esc(date)}</span>
            <span>${Number(post.views) || 0} ${lang === "bn" ? "ভিউ" : "views"}</span>
          </div>

          ${authorMarkup}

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
   Real Page Views + Published Articles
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
async function load() {
  if (!grid) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch("/api/posts", {
      signal: controller.signal,
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("Articles could not be loaded.");
    }

    const data = await response.json();
    allPosts = Array.isArray(data.posts) ? data.posts : [];

    const count = $("#postCount");
    if (count) {
      count.textContent = allPosts.length.toLocaleString(
        lang === "bn" ? "bn-BD" : "en-US"
      );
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
    image.src = imageUrl;
    image.alt = slide.alt_text || slide.alt || "ReadOn featured image";
    image.loading = index === 0 ? "eager" : "lazy";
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

/* Page view tracking */
fetch("/api/track", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ path: location.pathname }),
  keepalive: true
})
  .then(() => loadPublicStats())
  .catch(() => loadPublicStats());

/* Initial setup */
setLang(lang);
load();
loadHeroSlides();

if (window.lucide) {
  window.lucide.createIcons();
}
