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
      button.textContent=dark?"☀️":"🌙";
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