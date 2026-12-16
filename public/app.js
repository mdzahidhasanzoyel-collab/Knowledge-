
"use strict";

/* =========================================
   KNOWLEDGE — OPTIMIZED FRONTEND
   Existing features and API endpoints preserved
   Hero Image Slider added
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

function getHeroImageUrl(slide) {
  return slide?.image_url || slide?.image || slide?.url || "";
}

function isHeroSlideActive(slide) {
  if (slide.active === undefined || slide.active === null) {
    return true;
  }

  return (
    slide.active === true ||
    slide.active === 1 ||
    slide.active === "1" ||
    slide.active === "active"
  );
}

function validHeroImageUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    return false;
  }

  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function stopHeroAutoPlay() {
  if (heroAutoPlay) {
    clearInterval(heroAutoPlay);
    heroAutoPlay = null;
  }
}

function startHeroAutoPlay() {
  stopHeroAutoPlay();

  if (heroSlides.length <= 1) return;

  heroAutoPlay = setInterval(() => {
    showHeroSlide(heroCurrentIndex + 1);
  }, 5000);
}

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

    const arrows = heroSlider.querySelectorAll(".hero-slider-arrow");
    arrows.forEach(button => {
      button.style.display = "none";
    });

    return;
  }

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
    image.alt = slide.alt_text || "Knowledge featured image";
    image.loading = index === 0 ? "eager" : "lazy";
    image.decoding = "async";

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

  const arrows = heroSlider.querySelectorAll(".hero-slider-arrow");

  arrows.forEach(button => {
    button.style.display = heroSlides.length > 1 ? "" : "none";
  });

  heroCurrentIndex = 0;

  startHeroAutoPlay();
}

async function loadHeroSlides() {
  if (!heroSlider || !heroTrack) return;

  try {
    const response = await fetch("/api/hero-slides", {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("Hero slides could not be loaded.");
    }

    const data = await response.json();

    let slides = Array.isArray(data)
      ? data
      : Array.isArray(data.slides)
        ? data.slides
        : Array.isArray(data.data)
          ? data.data
          : [];

    heroSlides = slides
      .filter(slide => {
        return (
          slide &&
          isHeroSlideActive(slide) &&
          validHeroImageUrl(getHeroImageUrl(slide))
        );
      })
      .sort((a, b) => {
        return (
          (Number(a.sort_order) || 0) -
          (Number(b.sort_order) || 0)
        );
      });

    renderHeroSlides();

  } catch (error) {
    console.warn("Hero slider:", error);

    heroSlides = [];
    renderHeroSlides();
  }
}

/* Hero slider previous/next buttons */
if (heroSlider) {
  const previousButton =
    heroSlider.querySelector(
      '[data-hero-prev], .hero-slider-prev, .hero-slider-arrow.prev'
    );

  const nextButton =
    heroSlider.querySelector(
      '[data-hero-next], .hero-slider-next, .hero-slider-arrow.next'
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
