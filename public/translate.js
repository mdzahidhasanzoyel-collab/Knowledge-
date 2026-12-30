"use strict";

(() => {
  const root = document.documentElement;
  const languageCookie = "googtrans";

  function cookieValue() {
    return document.cookie.split(";").map(item => item.trim())
      .find(item => item.startsWith(languageCookie + "="))
      ?.split("=").slice(1).join("=") || "";
  }

  function isEnglish() {
    try { return decodeURIComponent(cookieValue()).includes("/bn/en"); }
    catch { return false; }
  }

  function writeTranslateCookie(language) {
    const value = language === "en" ? "/bn/en" : "/bn/bn";
    const maxAge = language === "en" ? 31536000 : 0;
    const cookie = languageCookie + "=" + (maxAge ? value : "") +
      "; path=/; max-age=" + maxAge + "; SameSite=Lax";
    document.cookie = cookie;
    const host = location.hostname;
    if (host && host !== "localhost" && !/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      document.cookie = cookie + "; domain=." + host;
    }
  }

  function applyLanguage(language) {
    const combo = document.querySelector(".goog-te-combo");
    if (!combo) return false;
    combo.value = language === "en" ? "en" : "bn";
    combo.dispatchEvent(new Event("change", { bubbles: true }));
    root.lang = language === "en" ? "en" : "bn";
    return true;
  }

  function setLanguage(language) {
    writeTranslateCookie(language);
    if (language === "bn") {
      location.reload();
      return;
    }
    if (applyLanguage("en")) return;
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
      themeButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.4A8.5 8.5 0 0 1 8.6 3.8 8.5 8.5 0 1 0 20.2 15.4Z"></path></svg>';
      header.appendChild(themeButton);
      themeButton.addEventListener("click", () => {
        setTheme(root.getAttribute("data-theme") === "dark" ? "light" : "dark");
      });
    }
  }

  function hideGoogleChrome() {
    if (document.getElementById("readonTranslateHide")) return;
    const style = document.createElement("style");
    style.id = "readonTranslateHide";
    style.textContent = `
      #readonGoogleTranslate,.goog-te-gadget,.goog-te-gadget-simple,
      .goog-te-combo,.goog-te-balloon-frame,.goog-te-menu-frame,
      .goog-te-banner-frame,.skiptranslate iframe,
      iframe.goog-te-banner-frame,.VIpgJd-ZVi9od-ORHb-OEVmcd,
      .VIpgJd-ZVi9od-l4eHX-hSRGPd{position:absolute!important;left:-10000px!important;top:auto!important;width:1px!important;height:1px!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important}
      body{top:0!important}
      html.translated-ltr body,html.translated-rtl body{top:0!important}
      .goog-text-highlight{background:transparent!important;box-shadow:none!important}
    `;
    document.head.appendChild(style);
  }

  function initGoogleTranslate() {
    if (document.getElementById("readonGoogleTranslate")) return;
    const mount = document.createElement("div");
    mount.id = "readonGoogleTranslate";
    mount.setAttribute("aria-hidden", "true");
    document.body.appendChild(mount);

    window.googleTranslateElementInit = () => {
      if (!window.google?.translate?.TranslateElement) return;
      new window.google.translate.TranslateElement({
        pageLanguage: "bn",
        includedLanguages: "bn,en",
        autoDisplay: false
      }, "readonGoogleTranslate");

      const target = isEnglish() ? "en" : "bn";
      root.lang = target;
      window.readonTranslateRefresh = () => applyLanguage(target);
      let attempts = 0;
      const timer = setInterval(() => {
        hideGoogleChrome();
        if (applyLanguage(target) || ++attempts > 30) clearInterval(timer);
      }, 250);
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
    hideGoogleChrome();
    initGoogleTranslate();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
