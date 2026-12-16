
"use strict";

/* =========================================
   KNOWLEDGE — OPTIMIZED FRONTEND
   Existing features and API endpoints preserved
   Hero Image Slider — Improved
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

/* =========================================
   HERO IMAGE SLIDER
========================================= */

let heroSlides = [];
let heroCurrentIndex = 0;
let heroAutoPlay = null;

const heroSlider = $("#heroSlider");
const heroTrack = $("#heroSlidesTrack");
const heroDots = $("#heroSliderDots");
const heroFallback = $("#heroFallbackArt");

/* Read image URL from different API field names */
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

/* Normalize active status */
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

  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    return value === 1;
  }

  const normalized = String(value).trim().toLowerCase();

  return [
    "1",
    "true",
    "active",
    "enabled",
    "published",
    "yes"
  ].includes(normalized);
}

/* Validate image URL */
function validHeroImageUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    return false;
  }

  try {
    const url = new URL(value, window.location.origin);

    return (
      url.protocol === "https:" ||
      url.protocol === "http:"
    );
  } catch {
    return false;
  }
}

/* Extract slides from different API response structures */
function extractHeroSlides(data) {
  if (Array.isArray(data)) {
    return data;
  }

  if (!data || typeof data !== "object") {
    return [];
  }

  if (Array.isArray(data.slides)) {
    return data.slides;
  }

  if (Array.isArray(data.data)) {
    return data.data;
  }

  if (Array.isArray(data.results)) {
    return data.results;
  }

  if (Array.isArray(data.items)) {
    return data.items;
  }

  if (data.data && typeof data.data === "object") {
    return extractHeroSlides(data.data);
  }

  if (data.result && typeof data.result === "object") {
    return extractHeroSlides(data.result);
  }

  return [];
}

/* Stop autoplay */
function stopHeroAutoPlay() {
  if (heroAutoPlay) {
    clearInterval(heroAutoPlay);
    heroAutoPlay = null;
  }
}

/* Start autoplay */
function startHeroAutoPlay() {
  stopHeroAutoPlay();

  if (heroSlides.length <= 1) return;

  if (document.hidden) return;

  heroAutoPlay = setInterval(() => {
    showHeroSlide(heroCurrentIndex + 1);
  }, 5000);
}

/* Show selected slide */
function showHeroSlide(index) {
  if (!heroTrack || !heroSlides.length) return;

  heroCurrentIndex =
    (index + heroSlides.length) % heroSlides.length;

  const slides = heroTrack.querySelectorAll(".hero-slide");
  const dots = heroDots?.querySelectorAll(".hero-slider-dot") || [];

  slides.forEach((slide, i) => {
    slide.classList.toggle("active", i === heroCurrentIndex);
  });

  dots.forEach((dot, i) => {
    dot.classList.toggle("active", i === heroCurrentIndex);

    dot.setAttribute(
      "aria-current",
      i === heroCurrentIndex ? "true" : "false"
    );
  });
}

/* Render slides */
function renderHeroSlides() {
  if (!heroTrack || !heroSlider) return;

  heroTrack.replaceChildren();

  if (heroDots) {
    heroDots.replaceChildren();
  }

  stopHeroAutoPlay();

  if (!heroSlides.length) {
    if (heroFallback) {
      heroFallback.style.display = "";
    }

    heroSlider.querySelectorAll(".hero-slider-arrow").forEach(button => {
      button.style.display = "none";
    });

    const previous = $("#heroPrevBtn");
    const next = $("#heroNextBtn");

    if (previous) previous.style.display = "none";
    if (next) next.style.display = "none";

    return;
  }

  /* Hide fallback when uploaded images exist */
  if (heroFallback) {
    heroFallback.style.display = "none";
  }

  heroSlides.forEach((slide, index) => {
    const imageUrl = getHeroImageUrl(slide);

    const slideElement = document.createElement("div");

    slideElement.className =
      "hero-slide" + (index === 0 ? " active" : "");

    const image = document.createElement("img");

    image.src = imageUrl;
    image.alt =
      slide.alt_text ||
      slide.alt ||
      "Knowledge featured image";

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

      dot.className =
        "hero-slider-dot" + (index === 0 ? " active" : "");

      dot.setAttribute(
        "aria-label",
        `Show slide ${index + 1}`
      );

      dot.setAttribute(
        "aria-current",
        index === 0 ? "true" : "false"
      );

      dot.addEventListener("click", () => {
        showHeroSlide(index);
        startHeroAutoPlay();
      });

      heroDots.appendChild(dot);
    }
  });

  /* Show arrows only when multiple slides exist */
  const arrows = heroSlider.querySelectorAll(".hero-slider-arrow");

  arrows.forEach(button => {
    button.style.display = heroSlides.length > 1 ? "" : "none";
  });

  const previous = $("#heroPrevBtn");
  const next = $("#heroNextBtn");

  if (previous) {
    previous.style.display = heroSlides.length > 1 ? "" : "none";
  }

  if (next) {
    next.style.display = heroSlides.length > 1 ? "" : "none";
  }

  heroCurrentIndex = 0;

  startHeroAutoPlay();
}

/* Load hero images from backend */
async function loadHeroSlides() {
  if (!heroSlider || !heroTrack) return;

  try {
    const response = await fetch("/api/hero-slides", {
      method: "GET",
      cache: "no-store",
      headers: {
        "Accept": "application/json"
      }
    });

    if (!response.ok) {
      throw new Error(
        `Hero API returned HTTP ${response.status}`
      );
    }

    const data = await response.json();

    const slides = extractHeroSlides(data);

    heroSlides = slides
      .filter(slide => {
        const imageUrl = getHeroImageUrl(slide);

        return (
          slide &&
          isHeroSlideActive(slide) &&
          validHeroImageUrl(imageUrl)
        );
      })
      .sort((a, b) => {
        const orderA = Number(
          a.sort_order ?? a.position ?? a.display_order ?? 0
        );

        const orderB = Number(
          b.sort_order ?? b.position ?? b.display_order ?? 0
        );

        return orderA - orderB;
      });

    console.log("Knowledge hero slides loaded:", heroSlides.length);

    renderHeroSlides();

  } catch (error) {
    console.error("Knowledge hero slider error:", error);

    heroSlides = [];
    renderHeroSlides();
  }
}

/* Hero previous/next buttons */
if (heroSlider) {
  const previousButton =
    heroSlider.querySelector(
      '#heroPrevBtn, [data-hero-prev], .hero-slider-prev, .hero-slider-arrow.prev'
    );

  const nextButton =
    heroSlider.querySelector(
      '#heroNextBtn, [data-hero-next], .hero-slider-next, .hero-slider-arrow.next'
    );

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

/* Pause autoplay when browser tab is hidden */
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopHeroAutoPlay();
  } else {
    startHeroAutoPlay();
  }
});

/* =========================================
   SEARCH
========================================= */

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
loadHeroSlides();

if (window.lucide) {
  window.lucide.createIcons();
}
