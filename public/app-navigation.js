(function(){
"use strict";
if(!/(; wv\)|ReadOnApp)/i.test(navigator.userAgent))return;
if(location.pathname==="/"||location.pathname==="/index.html")return;
if(document.getElementById("readonAppBackButton"))return;
if([...document.querySelectorAll("button,a,[role=button]")].some(x=>/^back$/i.test((x.textContent||"").trim())&&!x.hidden))return;
const b=document.createElement("button");
b.id="readonAppBackButton";b.type="button";b.textContent="Back";b.setAttribute("aria-label","Back to previous page");
b.addEventListener("click",function(){if(history.length>1)history.back();else location.href="/";});
const h=document.querySelector("header.topbar,header,.top");
if(h){h.insertBefore(b,h.firstChild);h.style.gap="8px";}
else document.body.appendChild(b);
const st=document.createElement("style");
st.textContent="#readonAppBackButton{flex:none;min-height:36px;padding:8px 13px;border:1px solid #d7e5dc;border-radius:10px;background:#f5faf6;color:#176b49;font:650 12px Inter,'Hind Siliguri',sans-serif;letter-spacing:.1px;cursor:pointer;box-shadow:0 1px 3px #102c1d0a}#readonAppBackButton:active{background:#eaf7ef;transform:scale(.98)}";
document.head.appendChild(st);
})();