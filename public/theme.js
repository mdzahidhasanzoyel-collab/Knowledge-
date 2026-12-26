"use strict";

(function(){
  const root=document.documentElement;
  const button=document.getElementById("themeToggleBtn");
  const meta=document.querySelector('meta[name="theme-color"]');

  let saved="light";
  try{
    saved=localStorage.getItem("readon_theme")==="dark"?"dark":"light";
  }catch{}

  function applyTheme(theme){
    const dark=theme==="dark";
    root.setAttribute("data-theme",dark?"dark":"light");
    if(meta)meta.setAttribute("content",dark?"#0d1711":"#eaf7ef");

    if(button){
      button.innerHTML=dark ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l-1.42 1.42m11.3-11.3 1.42-1.42"></path></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6.5 6.5 0 0 0 8.268 8.268c.344-.215.825-.003.803.401Z"></path></svg>';
      button.title=dark?"Light mode":"Dark mode";
      button.setAttribute("aria-label",dark?"Switch to light mode":"Switch to dark mode");
      button.setAttribute("aria-pressed",dark?"true":"false");
    }
  }

  applyTheme(saved);

  if(button){
    button.addEventListener("click",function(){
      const next=root.getAttribute("data-theme")==="dark"?"light":"dark";
      try{localStorage.setItem("readon_theme",next);}catch{}
      applyTheme(next);
    });
  }
})();