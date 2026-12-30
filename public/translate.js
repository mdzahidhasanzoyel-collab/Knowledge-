"use strict";

(() => {
  const root = document.documentElement;
  const languageCookie = "googtrans";
  const readCookie = () => document.cookie.split(";").map(x => x.trim()).find(x => x.startsWith(languageCookie + "="))?.split("=").slice(1).join("=") || "";
  const isEnglish = () => decodeURIComponent(readCookie()).includes("/bn/en");

  function setLanguage(language) {
    const value = language === "en" ? "/bn/en" : "";
    if (value) {
      document.cookie = languageCookie + "=" + value + "; path=/; max-age=31536000; SameSite=Lax; Secure";
    } else {
      document.cookie = languageCookie + "=; path=/; max-age=0; SameSite=Lax; Secure";
    }
    location.reload();
  }

  function setTheme(theme) {
    root.setAttribute("data-theme", theme);
    try { localStorage.setItem("readon_theme", theme); } catch {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#0d1711" : "#eaf7ef");
  }

  function addControls() {
    let header = document.querySelector(".head-actions, .top .actions, .topbar .actions, header .actions") ||
      document.querySelector(".topbar, .top, header");
    if (!header) {
      header = document.getElementById("readonGlobalControls");
      if (!header) {
        header = document.createElement("div");
        header.id = "readonGlobalControls";
        header.style.cssText = "position:fixed;top:12px;right:12px;z-index:100020;display:flex;align-items:center;gap:7px;padding:5px;border:1px solid var(--line,#d5e3d9);border-radius:12px;background:var(--surface,#fff);box-shadow:0 6px 24px rgba(0,0,0,.12)";
        document.body.appendChild(header);
      }
    }

    let language = document.getElementById("langBtn") || document.getElementById("readonLanguageToggle");
    if (!language) {
      language = document.createElement("button");
      language.id = "readonLanguageToggle";
      language.type = "button";
      language.className = "lang-btn";
      header.appendChild(language);
    }
    language.textContent = isEnglish() ? "বাংলা" : "English";
    language.setAttribute("aria-label", isEnglish() ? "Switch to Bengali" : "Switch to English");
    if (!language.dataset.readonLanguageBound) {
      language.dataset.readonLanguageBound = "true";
      language.addEventListener("click", event => {
        event.preventDefault();
        event.stopImmediatePropagation();
        setLanguage(isEnglish() ? "bn" : "en");
      }, true);
    }

    let themeButton = document.getElementById("themeToggleBtn");
    if (!themeButton) {
      themeButton = document.createElement("button");
      themeButton.id = "themeToggleBtn";
      themeButton.type = "button";
      themeButton.className = "theme-toggle";
      themeButton.setAttribute("aria-label", "Toggle dark mode");
      themeButton.innerHTML = '<span aria-hidden="true">◐</span>';
      header.appendChild(themeButton);
      themeButton.addEventListener("click", () => {
        setTheme(root.getAttribute("data-theme") === "dark" ? "light" : "dark");
      });
    }
  }

  function initGoogleTranslate() {
    if (document.getElementById("readonGoogleTranslate")) return;
    const mount = document.createElement("div");
    mount.id = "readonGoogleTranslate";
    mount.setAttribute("aria-hidden", "true");
    mount.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
    document.body.appendChild(mount);
    window.googleTranslateElementInit = () => {
      if (!window.google?.translate?.TranslateElement) return;
      new window.google.translate.TranslateElement({
        pageLanguage: "bn",
        includedLanguages: "bn,en",
        autoDisplay: false
      }, "readonGoogleTranslate");
    };
    if (!document.getElementById("readonGoogleTranslateScript")) {
      const script = document.createElement("script");
      script.id = "readonGoogleTranslateScript";
      script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
      script.async = true;
      document.head.appendChild(script);
    }
  }

  function init() {
    let saved = "light";
    try { saved = localStorage.getItem("readon_theme") === "dark" ? "dark" : "light"; } catch {}
    setTheme(saved);
    addControls();
    initGoogleTranslate();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
