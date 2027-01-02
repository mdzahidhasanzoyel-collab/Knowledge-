(function(){
"use strict";
if(window.__READON_NATIVE_APP__)return;
window.__READON_NATIVE_APP__=true;
document.documentElement.classList.add("readon-native-app");
document.documentElement.classList.toggle("ro-app-writers-view",location.hash==="#writers");
if(!localStorage.getItem("readon_app_language")){localStorage.setItem("readon_app_language","en");localStorage.setItem("knowledge_lang","en");}
else localStorage.setItem("knowledge_lang",localStorage.getItem("readon_app_language"));
document.documentElement.lang="en";
const applyAppEnglish=()=>{
 document.querySelectorAll("[data-en]").forEach(el=>{
  if(el.children.length===0){el.textContent=el.getAttribute("data-en");return;}
  el.childNodes.forEach(node=>{if(node.nodeType===3&&node.textContent.trim())node.textContent=el.getAttribute("data-en");});
 });
 document.querySelectorAll(".header-search input,#searchInput").forEach(el=>{el.placeholder="Search ReadOn";el.setAttribute("aria-label","Search ReadOn");});
};
applyAppEnglish();
const guestModeKey="readon_app_guest_mode";
const isGuestMode=()=>localStorage.getItem(guestModeKey)==="on";
const setGuestMode=enabled=>{localStorage.setItem(guestModeKey,enabled?"on":"off");document.documentElement.classList.toggle("ro-app-guest",!!enabled);};

const appHome = document.querySelector("#home");
const heroSection = appHome?.querySelector(".hero");
if (heroSection && !document.getElementById("readonAppSections")) {
 const section=document.createElement("section");
 section.id="readonAppSections";
 section.innerHTML='<div class="ro-app-section-head"><span class="ro-app-kicker">READON DISCOVER</span><h2>Explore ReadOn</h2><p>Choose a section to explore stories, updates and opportunities.</p></div><div class="ro-app-section-tabs" id="roAppSectionTabs"></div><div class="ro-app-section-content" id="roAppSectionContent"><div class="ro-app-loading">Loading content...</div></div>';
 heroSection.insertAdjacentElement("afterend",section);
 const headerSearch=document.querySelector(".topbar .header-search");
 if(headerSearch&&!document.querySelector(".ro-app-search-wrap")){
  const searchWrap=document.createElement("div");searchWrap.className="ro-app-search-wrap";
  searchWrap.appendChild(headerSearch);heroSection.insertAdjacentElement("afterend",searchWrap);
 }
 const appStyle=document.createElement("style");
 appStyle.textContent=`
 html.readon-native-app #categories,html.readon-native-app #latest,html.readon-native-app .writers-section{display:none!important}html.readon-native-app.ro-app-writers-view .writers-section{display:block!important}html.readon-native-app.ro-app-writers-view #readonAppSections{display:none!important}
 html.readon-native-app #readonAppSections{padding:20px 14px 24px;background:var(--surface,#f5faf6)}
 html.readon-native-app .ro-app-section-head{margin:0 0 15px}
 html.readon-native-app .ro-app-kicker{font-size:10px;font-weight:800;letter-spacing:1.2px;color:#16845b}
 html.readon-native-app .ro-app-section-head h2{margin:5px 0;font-size:21px;line-height:1.35;color:var(--text,#17251d)}
 html.readon-native-app .ro-app-section-head p{margin:0;color:var(--muted,#6d7e72);font-size:12px}
 html.readon-native-app .ro-app-section-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:14px 0}
 html.readon-native-app .ro-app-section-tab{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:75px;padding:9px 4px;border:1px solid #dce9df;border-radius:13px;background:#fff;color:#254331;font:700 11px Inter,'Hind Siliguri',sans-serif}
 html.readon-native-app .ro-app-section-tab i{width:22px;height:22px;color:#16845b}
 html.readon-native-app .ro-app-section-tab.active{background:#e4f5e9;border-color:#16845b;color:#0e6545;box-shadow:0 4px 14px #16845b15}
 html.readon-native-app .ro-app-content-categories{display:flex;gap:7px;overflow-x:auto;padding:2px 0 12px;scrollbar-width:none}
 html.readon-native-app .ro-app-content-categories button{flex:none;padding:7px 12px;border:1px solid #d5e3d9;border-radius:22px;background:#fff;color:#345440;font:600 11px Inter,'Hind Siliguri',sans-serif}
 html.readon-native-app .ro-app-content-categories button.active{background:#16845b;color:#fff;border-color:#16845b}
 html.readon-native-app .ro-app-content-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}
 html.readon-native-app .ro-app-content-card{display:flex;flex-direction:column;min-width:0;overflow:hidden;border:1px solid #dce8df;border-radius:13px;background:#fff;color:#17251d;box-shadow:0 3px 12px #102c1d0a;cursor:pointer}
 html.readon-native-app .ro-app-content-card:focus-visible{outline:2px solid #16845b;outline-offset:2px}
 html.readon-native-app .ro-app-content-card img{width:100%;aspect-ratio:16/10;object-fit:cover;background:#eaf7ef}
 html.readon-native-app .ro-app-content-card-body{display:flex;flex:1;flex-direction:column;padding:10px}
 html.readon-native-app .ro-app-content-card small{color:#16845b;font-weight:700;font-size:10px}
 html.readon-native-app .ro-app-content-card h3{margin:5px 0 8px;font-size:13px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
 html.readon-native-app .ro-app-content-card .readon-reactions{margin-top:auto;display:flex;gap:3px;flex-wrap:wrap}
 html.readon-native-app .ro-app-content-card .readon-reaction{min-height:26px;padding:2px 4px;border:0;background:transparent}
 html.readon-native-app .ro-app-content-card .readon-reaction svg{width:15px;height:15px}
 html.readon-native-app .ro-app-content-card .readon-reaction-count{font-size:9px}
 html.readon-native-app .ro-app-card-actions{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;padding-top:8px;border-top:1px solid #e7eee9}
 html.readon-native-app .ro-app-card-actions button{display:inline-flex;align-items:center;gap:4px;min-height:29px;padding:4px 6px;border:1px solid #e0ebe3;border-radius:8px;background:#f7fbf8;color:#31513c;font:600 9px Inter,sans-serif}
 html.readon-native-app .ro-app-card-actions svg{width:13px;height:13px}
 html.readon-native-app[data-theme="dark"] .ro-app-card-actions{border-color:#345441}
 html.readon-native-app[data-theme="dark"] .ro-app-card-actions button{background:#1a3023;color:#d9e9dd;border-color:#345441}
 html.readon-native-app .ro-app-loading{padding:25px;text-align:center;color:#718177;font-size:12px}
 html.readon-native-app[data-theme="dark"] #readonAppSections{background:#0d1711}
 html.readon-native-app[data-theme="dark"] .ro-app-section-head h2{color:#edf5ef}
 html.readon-native-app[data-theme="dark"] .ro-app-section-head p{color:#b7c7bc}
 html.readon-native-app[data-theme="dark"] .ro-app-section-tab,html.readon-native-app[data-theme="dark"] .ro-app-content-categories button{background:#14231a;color:#d8e7dc;border-color:#345441}
 html.readon-native-app[data-theme="dark"] .ro-app-section-tab.active,html.readon-native-app[data-theme="dark"] .ro-app-content-categories button.active{background:#1d5037;color:#e5fff0}
 html.readon-native-app[data-theme="dark"] .ro-app-content-card{background:#14231a;color:#edf5ef;border-color:#345441}
 @media(max-width:370px){html.readon-native-app .ro-app-section-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}html.readon-native-app .ro-app-content-grid{grid-template-columns:1fr}}
 `;
 document.head.appendChild(appStyle);
 const tabs=section.querySelector("#roAppSectionTabs"),content=section.querySelector("#roAppSectionContent");
 const sectionInfo={article:{label:"Article",icon:"book-open"},news:{label:"News Portal",icon:"newspaper"},post:{label:"Post",icon:"layers"},job:{label:"Job",icon:"briefcase-business"}};
 let currentType=new URLSearchParams(location.search).get("section")==="job"?"job":"article",currentCategory="all",contentPosts=[],contentCategories=[];
 const escApp=value=>String(value||"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
 const typeOf=p=>p.post_type||((Number(p.is_news)||p.is_news===true||p.is_news==="1")?"news":"article");
 function userActionKey(kind){return "readon_app_"+kind+"_"+String(window.__readonAppUserId||"guest").replace(/[^a-zA-Z0-9_-]/g,"_");}
 function readActionSet(kind){try{return new Set(JSON.parse(localStorage.getItem(userActionKey(kind))||"[]").map(String));}catch(_){return new Set();}}
 function writeActionSet(kind,set){localStorage.setItem(userActionKey(kind),JSON.stringify([...set]));}
 function cardActionsMarkup(p){const id=String(p.id||p.slug||"");const saved=readActionSet("saved").has(id);const url="/article.html?slug="+encodeURIComponent(p.slug||"");return '<div class="ro-app-card-actions"><button type="button" data-card-action="share" data-post-id="'+escApp(id)+'" data-post-title="'+escApp(p.title_en||p.title_bn||"ReadOn")+'" data-post-url="'+url+'"><i data-lucide="share-2"></i><span>Share</span></button><button type="button" data-card-action="comments" data-post-url="'+url+'"><i data-lucide="message-circle"></i><span>Comments</span></button><button type="button" data-card-action="save" data-post-id="'+escApp(id)+'"><i data-lucide="'+(saved?"bookmark-check":"bookmark")+'"></i><span>'+(saved?"Saved":"Save")+'</span></button><button type="button" data-card-action="hide" data-post-id="'+escApp(id)+'"><i data-lucide="eye-off"></i><span>Hide</span></button></div>';}
 function render(){
  const available=isGuestMode()?["article"]:Object.keys(sectionInfo);
  if(!available.length){tabs.innerHTML="";content.innerHTML='<div class="ro-app-loading">এখনো কোনো কনটেন্ট প্রকাশিত হয়নি।</div>';return;}
  if(!available.includes(currentType))currentType=available[0];
  tabs.innerHTML=available.map(type=>'<button type="button" class="ro-app-section-tab '+(type===currentType?"active":"")+'" data-app-type="'+type+'"><i data-lucide="'+sectionInfo[type].icon+'"></i><span>'+sectionInfo[type].label+'</span></button>').join("");
  const rows=contentPosts.filter(p=>typeOf(p)===currentType);
  const cats=[...new Set([...contentCategories.filter(x=>x.content_type===currentType).map(x=>String(x.name||"").trim()),...rows.map(p=>String(p.category||"").trim())].filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  if(currentCategory!=="all"&&!cats.includes(currentCategory))currentCategory="all";
  const hidden=readActionSet("hidden");const filtered=rows.filter(p=>(currentCategory==="all"||p.category===currentCategory)&&!hidden.has(String(p.id||p.slug||"")));
  const chips=['<button type="button" class="'+(currentCategory==="all"?"active":"")+'" data-app-category="all">All</button>',...cats.map(c=>'<button type="button" class="'+(currentCategory===c?"active":"")+'" data-app-category="'+escApp(c)+'">'+escApp(c)+'</button>')].join("");
  const totalViews=rows.reduce((sum,p)=>sum+Math.max(0,Number(p.views)||0),0);
  const countLabel=sectionInfo[currentType].label;
  content.innerHTML='<div class="ro-app-type-stats"><div><strong>'+rows.length.toLocaleString()+'</strong><span>Total '+countLabel+'</span></div><div><strong>'+totalViews.toLocaleString()+'</strong><span>Total Views</span></div></div><div class="ro-app-content-categories">'+chips+'</div><div class="ro-app-content-grid">'+(filtered.length?filtered.map(p=>{
   const title=(localStorage.getItem("knowledge_lang")==="en"?(p.title_en||p.title_bn):(p.title_bn||p.title_en))||"ReadOn";
   const img=p.image?'<img src="'+escApp(window.ReadOnImage?window.ReadOnImage(p.image,600):p.image)+'" alt="'+escApp(title)+'" loading="lazy">':'<img src="/Favicon.png" alt="ReadOn">';
   return '<article class="ro-app-content-card" role="link" tabindex="0" data-app-post-url="/article.html?slug='+encodeURIComponent(p.slug||"")+'">'+img+'<div class="ro-app-content-card-body"><small>'+escApp(p.category||sectionInfo[currentType].label)+'</small><h3>'+escApp(title)+'</h3>'+ (typeof reactionMarkup==="function"?reactionMarkup(p):"")+cardActionsMarkup(p)+'</div></article>';
  }).join(""):'<div class="ro-app-loading">No published content in this section yet.</div>')+'</div>';
  if(window.lucide)window.lucide.createIcons({root:section});
 }
 tabs.addEventListener("click",e=>{const b=e.target.closest("[data-app-type]");if(!b)return;currentType=b.dataset.appType;currentCategory="all";render();});
 content.addEventListener("click",e=>{
  const chip=e.target.closest("[data-app-category]");if(chip){currentCategory=chip.dataset.appCategory;render();return;}
  const action=e.target.closest("[data-card-action]");
  if(action){e.stopPropagation();const kind=action.dataset.cardAction,id=String(action.dataset.postId||"");if(kind==="comments"){location.href=action.dataset.postUrl;return;}if(kind==="save"){const saved=readActionSet("saved");saved.has(id)?saved.delete(id):saved.add(id);writeActionSet("saved",saved);render();return;}if(kind==="hide"){const hidden=readActionSet("hidden");hidden.add(id);writeActionSet("hidden",hidden);render();return;}if(kind==="share"){const shareUrl=new URL(action.dataset.postUrl,location.origin).href;const shareData={title:action.dataset.postTitle||"ReadOn",url:shareUrl};if(navigator.share)navigator.share(shareData).catch(()=>{});else if(navigator.clipboard?.writeText)navigator.clipboard.writeText(shareUrl).then(()=>alert("Link copied."),()=>{});return;}}
  const share=e.target.closest("[data-share-url]");if(share&&typeof shareReadOnArticle==="function"){e.stopPropagation();shareReadOnArticle(share.dataset.shareTitle,share.dataset.shareUrl);return;}
  const reaction=e.target.closest("[data-reaction]");if(reaction&&typeof submitPostReaction==="function"){e.stopPropagation();submitPostReaction(reaction);return;}
  const card=e.target.closest("[data-app-post-url]");if(card&&!e.target.closest("button,a"))location.href=card.dataset.appPostUrl;
 });
 content.addEventListener("keydown",e=>{const card=e.target.closest("[data-app-post-url]");if(card&&(e.key==="Enter"||e.key===" ")){e.preventDefault();location.href=card.dataset.appPostUrl;}});
 const loadContent=async()=>{
  try{
   const [postsResponse,categoriesResponse]=await Promise.all([fetch("/api/posts",{cache:"no-store"}),fetch("/api/content-categories",{cache:"no-store"})]);
   if(!postsResponse.ok)throw Error();
   const d=await postsResponse.json();
   contentPosts=Array.isArray(d.posts)?d.posts:[];
   if(categoriesResponse.ok){const categoryData=await categoriesResponse.json();contentCategories=Array.isArray(categoryData.categories)?categoryData.categories:[];}
   render();
   contentPosts.forEach(p=>{if(typeof loadPostReactions==="function")loadPostReactions(p);});
  }
  catch(_){content.innerHTML='<div class="ro-app-loading">Could not load content. Please try again.</div>';}
 };
 window.__readonRenderSections=render;
 loadContent();
}

const CLIENT_ID="953658301028-83d9utv592n0ut2pbq665ead970igfch.apps.googleusercontent.com";
const css=document.createElement("style");
css.textContent=`
html.readon-native-app{height:auto!important;min-height:100%!important;overflow-x:hidden!important;overflow-y:visible!important;overscroll-behavior-y:contain!important}html.readon-native-app body{display:block!important;height:auto!important;min-height:100vh!important;margin:0!important;padding-top:0!important;padding-bottom:calc(12px + env(safe-area-inset-bottom))!important;overflow-x:hidden!important;overflow-y:auto!important;overscroll-behavior-y:contain!important;-webkit-overflow-scrolling:touch!important;touch-action:pan-y!important;position:relative!important}html.readon-native-app body>*{touch-action:pan-y}html.readon-native-app,html.readon-native-app *{scrollbar-width:none!important}html.readon-native-app *::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}html.readon-native-app:not(.ro-app-ready) body{visibility:hidden!important}html.readon-native-app.ro-app-ready body{visibility:visible!important}html.readon-native-app.ro-app-auth-open body>*:not(#readonAppAuthGate){visibility:hidden!important}html.readon-native-app #readonAppAuthGate{visibility:visible!important}
html.readon-native-app body{padding-bottom:calc(12px + env(safe-area-inset-bottom))}
html.readon-native-app .topbar{margin-top:-4px!important;min-height:60px!important;height:auto!important;padding:7px 10px!important;gap:7px!important;position:sticky!important;top:0!important;z-index:1000!important;display:flex!important;align-items:center!important;flex-wrap:nowrap!important}
html.readon-native-app .topbar .brand{display:flex!important;align-items:center!important;gap:7px!important;flex:0 0 auto!important;min-width:0!important;max-width:25%!important;font-size:17px!important;white-space:nowrap!important;overflow:hidden!important}
html.readon-native-app .topbar .brand>span:last-child{min-width:0!important;overflow:hidden!important;text-overflow:ellipsis!important;line-height:1.15!important}
html.readon-native-app .topbar .brand small{display:none!important}
html.readon-native-app .topbar nav{display:none!important}html.readon-native-app .stats-strip{display:none!important}
html.readon-native-app .topbar .header-search{display:none!important}html.readon-native-app .ro-app-search-wrap{width:100%;box-sizing:border-box;padding:10px 14px 2px;background:var(--surface,#f5faf6)}html.readon-native-app .ro-app-search-wrap .header-search{display:flex!important;width:100%!important;max-width:none!important;min-width:0!important;height:46px!important;margin:0!important;padding:0 15px!important;border:1px solid #d5e3d9!important;border-radius:13px!important;background:#fff!important;box-shadow:0 3px 12px #102c1d0a!important}html.readon-native-app .ro-app-search-wrap .header-search input{font-size:14px!important;min-width:0!important}html.readon-native-app[data-theme="dark"] .ro-app-search-wrap{background:#0d1711}html.readon-native-app[data-theme="dark"] .ro-app-search-wrap .header-search{background:#14231a!important;border-color:#345441!important;color:#edf5ef!important}html.readon-native-app .topbar .header-search input{font-size:10px!important}html.readon-native-app .topbar .head-actions{display:flex!important;align-items:center!important;justify-content:flex-end!important;gap:5px!important;flex:0 0 auto!important;min-width:0!important;margin-left:0!important}
html.readon-native-app .topbar .head-actions #readonNotificationMount,html.readon-native-app .topbar .head-actions #themeToggleBtn,html.readon-native-app .topbar .head-actions #langBtn,html.readon-native-app .topbar .head-actions .admin-link,html.readon-native-app .topbar .head-actions .menu-btn{display:none!important}
html.readon-native-app #readonAppProfile[hidden]{display:none!important}
html.readon-native-app #readonAppProfile{display:flex!important;align-items:center!important;gap:7px!important;max-width:clamp(88px,27vw,132px)!important;min-width:0!important;padding:4px 7px!important;border:0!important;border-radius:0!important;background:transparent!important;color:#17251d!important;text-decoration:none!important;font:650 11px Inter,'Hind Siliguri',sans-serif!important;box-shadow:none!important}
html.readon-native-app #readonAppProfile .ro-profile-avatar{position:relative;display:block;flex:0 0 34px;width:34px;height:34px}
html.readon-native-app #readonAppProfile img{width:34px;height:34px;border-radius:50%;object-fit:cover;background:#eaf7ef;border:2px solid #d4e9da;box-shadow:0 2px 7px #102c1d18}
html.readon-native-app #readonAppProfile .ro-profile-online{position:absolute;right:0;bottom:0;display:block!important;width:10px;height:10px;border:2px solid #fff;border-radius:50%;background:#16a34a}
html.readon-native-app #readonAppProfile .ro-profile-copy{display:flex;flex-direction:column;min-width:0;gap:2px;line-height:1.15}
html.readon-native-app #readonAppProfile .ro-profile-name{display:block;max-width:112px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:750}
html.readon-native-app #readonAppProfile .ro-profile-status{display:none!important}
html.readon-native-app #readonAppProfile[hidden]{display:none!important}
html.readon-native-app #readonAppMenu{width:39px;height:39px;flex:0 0 39px;display:grid;place-items:center;border:1px solid #cfe3d5;border-radius:10px;background:#edf8f1;color:#0e6545;font-size:21px;line-height:1;box-shadow:none}
html.readon-native-app #readonAppSettingsPanel{position:fixed;inset:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);z-index:2147483001;width:100%;max-height:none;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;padding:18px 16px 24px;border:0;border-radius:0;background:#fff;color:#17251d;box-shadow:0 16px 44px #102c1d35;font:13px Inter,'Hind Siliguri',sans-serif}
html.readon-native-app #readonAppSettingsPanel[hidden]{display:none!important}
html.readon-native-app #readonAppSettingsPanel .ro-menu-head{display:flex;align-items:center;gap:10px;padding:3px 2px 12px;border-bottom:1px solid #e5eee8}html.readon-native-app #roMenuBack{min-height:36px;padding:7px 12px;border:1px solid #d8e7dc;border-radius:9px;background:#f5faf6;color:#176b49;font:650 12px Inter,'Hind Siliguri',sans-serif}
html.readon-native-app #readonAppSettingsPanel .ro-menu-avatar{width:46px;height:46px;flex:0 0 46px;border-radius:50%;object-fit:cover;background:#eaf7ef;border:2px solid #d4e9da}
html.readon-native-app #readonAppSettingsPanel .ro-menu-user{min-width:0;flex:1}
html.readon-native-app #readonAppSettingsPanel .ro-menu-user strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}
html.readon-native-app #readonAppSettingsPanel .ro-menu-user small{display:block;margin-top:4px;color:#16845b;font-size:10px;font-weight:700}
html.readon-native-app #roMenuWriterLink{display:flex!important}html.readon-native-app #readonAppSettingsPanel .ro-menu-links{display:flex;flex-direction:column;gap:8px;margin:18px 0}
html.readon-native-app #readonAppSettingsPanel .ro-menu-links a,html.readon-native-app #readonAppSettingsPanel .ro-menu-links button{display:flex;align-items:center;gap:8px;min-height:42px;margin:0;padding:8px 10px;border:1px solid #e0ebe3;border-radius:11px;background:#f7fbf8;color:#254331;text-decoration:none;text-align:left;font:650 11px Inter,'Hind Siliguri',sans-serif}
html.readon-native-app #readonAppSettingsPanel .ro-menu-links i{width:16px;height:16px;color:#16845b}
html.readon-native-app #readonAppSettingsPanel .ro-menu-divider{height:1px;margin:10px 0;background:#e5eee8}
html.readon-native-app #readonAppSettingsPanel .ro-menu-setting{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:10px 2px;color:inherit;font-size:12px}
html.readon-native-app #readonAppSettingsPanel input{width:20px;height:20px;accent-color:#16845b}
html.readon-native-app #readonAppSettingsPanel .ro-menu-action{width:100%;min-height:41px;margin-top:6px;border:0;border-radius:11px;background:#e9f5ed;color:#0e6545;font-weight:750}
html.readon-native-app #readonAppSettingsPanel .ro-menu-logout{background:#fff0ed;color:#b42318}
html.readon-native-app #readonAppAuthGate{position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;overflow:auto;padding:calc(16px + env(safe-area-inset-top)) 14px calc(16px + env(safe-area-inset-bottom));background:radial-gradient(circle at 50% 0%,#1b8058 0,#0d2d20 48%,#101713 100%);font-family:Inter,'Hind Siliguri',sans-serif}
html.readon-native-app #readonAppAuthGate[hidden]{display:none}
html.readon-native-app .ro-app-auth-card{width:min(420px,100%);max-height:100%;overflow:auto;padding:22px 18px;border:1px solid #ffffff20;border-radius:22px;background:#fafffb;box-shadow:0 24px 80px #0005;color:#17251d}
html.readon-native-app .ro-app-auth-brand{display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:10px}
html.readon-native-app .ro-app-auth-brand img{width:42px;height:42px;object-fit:contain}
html.readon-native-app .ro-app-auth-card h1{margin:0;text-align:center;font-size:23px;line-height:1.3}
html.readon-native-app .ro-app-auth-sub{margin:7px 0 16px;text-align:center;color:#66766b;font-size:12px;line-height:1.6}
html.readon-native-app .ro-app-auth-card form{display:grid;gap:9px}
html.readon-native-app .ro-app-auth-card input,html.readon-native-app .ro-app-auth-card select,html.readon-native-app .ro-app-auth-card textarea{width:100%;min-height:44px;box-sizing:border-box;padding:0 12px;border:1px solid #d8e5dc;border-radius:11px;background:#fff;color:#17251d;font:13px Inter,'Hind Siliguri',sans-serif;outline-color:#16845b}
html.readon-native-app .ro-app-auth-card textarea{min-height:70px;padding:10px 12px;resize:vertical}
html.readon-native-app .ro-app-auth-card button{min-height:44px;border:0;border-radius:11px;background:#16845b;color:#fff;font:700 13px Inter,'Hind Siliguri',sans-serif;cursor:pointer}
html.readon-native-app .ro-app-auth-card button:disabled{opacity:.6}
html.readon-native-app .ro-app-auth-secondary{background:#e9f5ed!important;color:#0e6545!important}
html.readon-native-app .ro-app-auth-google{width:100%;margin-top:9px;border:1px solid #d8e5dc!important;background:#fff!important;color:#25372d!important}
html.readon-native-app .ro-app-auth-status{min-height:19px;margin:7px 0 0;color:#b42318;text-align:center;font-size:12px;line-height:1.5}
html.readon-native-app .ro-app-auth-foot{margin:12px 0 0;text-align:center;color:#77867c;font-size:10px;line-height:1.5}
html.readon-native-app #readonLiveChat .ro-chat-launch{bottom:calc(88px + env(safe-area-inset-bottom))!important}
html.readon-native-app #readonLiveChat .ro-chat-panel{bottom:145px!important;height:min(650px,calc(100dvh - 165px))!important}
html.readon-native-app .readon-footer{display:none!important}html.readon-native-app .ro-app-policy-panel{position:fixed;inset:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);z-index:2147483002;overflow-y:auto;padding:14px 14px 26px;background:#fff;color:#17251d;font-size:13px}html.readon-native-app .ro-app-policy-panel[hidden]{display:none!important}html.readon-native-app .ro-app-policy-head{display:flex;align-items:center;gap:12px;margin-bottom:14px}html.readon-native-app .ro-app-policy-head button{min-height:36px;padding:7px 12px;border:1px solid #d8e7dc;border-radius:9px;background:#f5faf6;color:#176b49;font-weight:700}html.readon-native-app .ro-app-policy-head h2{margin:0;font-size:18px}html.readon-native-app .ro-app-policy-panel .readon-footer{display:block!important;margin:0!important;padding:16px!important;border-radius:14px!important}html.readon-native-app .ro-app-policy-panel .readon-footer-main{display:flex!important;flex-direction:column!important;gap:18px!important}html.readon-native-app .ro-app-policy-panel .readon-footer-bottom{display:flex!important;flex-direction:column!important;gap:8px!important}html.readon-native-app[data-theme="dark"] .ro-app-policy-panel{background:#0d1711;color:#edf5ef}
html.readon-native-app .readon-footer-main{gap:14px!important}
html.readon-native-app .readon-footer-column p,html.readon-native-app .readon-footer-brand p{margin:7px 0!important}
html.readon-native-app .readon-footer-bottom{margin-top:15px!important;padding-top:12px!important;gap:7px!important}
html.readon-native-app main>.section,html.readon-native-app main>.writers-section,html.readon-native-app main>.services-section{padding-top:25px!important;padding-bottom:25px!important}
html.readon-native-app.ro-app-guest #readonAppProfile{display:none!important}
html.readon-native-app.ro-app-guest #readonAppSettingsPanel .ro-menu-links a[href="/news.html"],html.readon-native-app.ro-app-guest #readonAppSettingsPanel .ro-menu-links a[href="/?section=job"],html.readon-native-app.ro-app-guest #readonAppSettingsPanel .ro-menu-links a[href="/#ebooks"],html.readon-native-app.ro-app-guest #readonAppSettingsPanel .ro-menu-links a[href="/mistry-lagbe/"],html.readon-native-app.ro-app-guest #readonAppSettingsPanel .ro-menu-links a[href="/kotha"],html.readon-native-app.ro-app-guest #readonAppSettingsPanel .ro-menu-links a[href="/profile.html"],html.readon-native-app.ro-app-guest #readonAppSettingsPanel .ro-menu-links button{display:none!important}
html.readon-native-app.ro-app-guest #readonAppSettingsPanel .ro-menu-links{grid-template-columns:1fr}
html.readon-native-app.ro-app-guest #readonAppSettingsPanel .ro-menu-head{display:none!important}
html.readon-native-app.ro-app-guest #readonLiveChat,html.readon-native-app.ro-app-guest .readon-footer,html.readon-native-app.ro-app-guest main>.writers-section,html.readon-native-app.ro-app-guest main>.services-section,html.readon-native-app.ro-app-guest main>.section:not(#readonAppSections){display:none!important}
html.readon-native-app.ro-app-guest #home>section:not(.hero):not(#readonAppSections){display:none!important}
html.readon-native-app[data-theme="dark"] #readonAppProfile,html.readon-native-app[data-theme="dark"] #readonAppMenu{background:#14231a!important;color:#edf5ef!important;border-color:#385744!important}
html.readon-native-app[data-theme="dark"] #readonAppSettingsPanel{background:#14231a;color:#edf5ef;border-color:#385744}
html.readon-native-app[data-theme="dark"] #readonAppSettingsPanel .ro-menu-links a,html.readon-native-app[data-theme="dark"] #readonAppSettingsPanel .ro-menu-links button{background:#1a3023;color:#e2f1e6;border-color:#345441}
html.readon-native-app[data-theme="dark"] #readonAppSettingsPanel .ro-menu-divider{background:#345441}
html.readon-native-app[data-theme="dark"] #readonAppSettingsPanel .ro-menu-action{background:#1d5037;color:#d9f8e5}
html.readon-native-app[data-theme="dark"] .post-card,html.readon-native-app[data-theme="dark"] .post-content,html.readon-native-app[data-theme="dark"] .reader-section,html.readon-native-app[data-theme="dark"] .article-wrap,html.readon-native-app[data-theme="dark"] .article-body,html.readon-native-app[data-theme="dark"] .profile-card,html.readon-native-app[data-theme="dark"] .registration-dialog{background:#14231a!important;color:#edf5ef!important;border-color:#345441!important}
html.readon-native-app[data-theme="dark"] .post-card-title,html.readon-native-app[data-theme="dark"] .post-content h3,html.readon-native-app[data-theme="dark"] .article-wrap h1,html.readon-native-app[data-theme="dark"] .article-wrap h2,html.readon-native-app[data-theme="dark"] .article-wrap strong{color:#f0f7f2!important}
html.readon-native-app[data-theme="dark"] .post-content p,html.readon-native-app[data-theme="dark"] .post-meta,html.readon-native-app[data-theme="dark"] .article-wrap p,html.readon-native-app[data-theme="dark"] .article-meta,html.readon-native-app[data-theme="dark"] .article-body{color:#d0ddd4!important}
html.readon-native-app[data-theme="dark"] .post-image,html.readon-native-app[data-theme="dark"] .empty-state{background:#1a3023!important}
html.readon-native-app[data-theme="dark"] .read-more,html.readon-native-app[data-theme="dark"] .article-back,html.readon-native-app[data-theme="dark"] .article-share-button{background:#1d5037!important;color:#d9f8e5!important;border-color:#45634f!important}
@media(max-width:600px){
 html.readon-native-app .topbar{min-height:56px!important;padding:6px 8px!important}
 html.readon-native-app .topbar .brand{max-width:30%!important;font-size:15px!important}
 html.readon-native-app .topbar .brand-mark{width:29px!important;height:29px!important;min-width:29px!important}
 html.readon-native-app .topbar .head-actions{gap:5px!important}
 html.readon-native-app #readonAppProfile{max-width:clamp(108px,36vw,154px)!important;padding-right:6px!important}
 html.readon-native-app #readonAppProfile .ro-profile-avatar,html.readon-native-app #readonAppProfile img{width:29px;height:29px;flex-basis:29px}
 html.readon-native-app #readonAppProfile .ro-profile-name{max-width:85px}
 html.readon-native-app #readonAppMenu{width:37px;height:37px;flex-basis:37px}
 html.readon-native-app #readonAppSettingsPanel{top:calc(56px + env(safe-area-inset-top));}
 html.readon-native-app .readon-footer-main{grid-template-columns:1fr 1fr!important}
 html.readon-native-app .readon-footer-brand{grid-column:1/-1}
 html.readon-native-app .readon-footer-bottom{display:flex;flex-direction:column;text-align:center}
 html.readon-native-app #readonLiveChat .ro-chat-launch{right:13px!important;bottom:calc(82px + env(safe-area-inset-bottom))!important}
}
@media(max-height:620px){html.readon-native-app #readonAppAuthGate{place-items:start center}html.readon-native-app .ro-app-auth-card{padding:16px;border-radius:18px}}
html.readon-native-app{scroll-padding-top:calc(60px + env(safe-area-inset-top))}
html.readon-native-app body{padding-top:env(safe-area-inset-top)!important;padding-bottom:calc(14px + env(safe-area-inset-bottom))!important}html.readon-native-app .topbar{padding-top:calc(7px + env(safe-area-inset-top))!important}
html.readon-native-app #readonAppSettingsPanel{overscroll-behavior-y:contain;-webkit-overflow-scrolling:touch}
html.readon-native-app.ro-app-menu-open,html.readon-native-app.ro-app-menu-open body{overflow:hidden!important;overscroll-behavior:none!important}
html.readon-native-app .ro-app-type-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:4px 0 14px}
html.readon-native-app .ro-app-type-stats>div{display:flex;flex-direction:column;gap:3px;padding:11px 12px;border:1px solid #dce8df;border-radius:12px;background:#fff;min-width:0}
html.readon-native-app .ro-app-type-stats strong{font:800 20px Inter,'Hind Siliguri',sans-serif;color:#16845b}
html.readon-native-app .ro-app-type-stats span{font:600 10px Inter,'Hind Siliguri',sans-serif;color:#718177}
html.readon-native-app[data-theme="dark"] .ro-app-type-stats>div{background:#14231a;border-color:#345441}
html.readon-native-app[data-theme="dark"] .ro-app-type-stats span{color:#b7c7bc}
@media(max-width:600px){
 html.readon-native-app .topbar .brand{max-width:25%!important;font-size:14px!important}
 html.readon-native-app .ro-app-search-wrap{padding:9px 12px 1px!important}html.readon-native-app .ro-app-search-wrap .header-search{height:44px!important}html.readon-native-app .ro-app-search-wrap .header-search input{font-size:13px!important}
 html.readon-native-app #readonAppProfile{max-width:clamp(80px,25vw,112px)!important;padding:2px!important;gap:5px!important}
 html.readon-native-app #readonAppProfile .ro-profile-avatar,html.readon-native-app #readonAppProfile img{width:30px;height:30px;flex-basis:30px}
 html.readon-native-app #readonAppProfile .ro-profile-name{max-width:65px}
 html.readon-native-app #readonAppProfile .ro-profile-status{font-size:8px}
 html.readon-native-app #readonAppMenu{width:35px;height:35px;flex-basis:35px}
}

`;
document.head.appendChild(css);
const settings=document.createElement("button");
settings.id="readonAppMenu";settings.type="button";settings.textContent="☰";settings.setAttribute("aria-label","Open app navigation");
const panel=document.createElement("section");
panel.id="readonAppSettingsPanel";panel.hidden=true;
panel.innerHTML='<div class="ro-menu-head"><img class="ro-menu-avatar" src="/Favicon.png" alt="ReadOn profile"><div class="ro-menu-user"><strong id="roMenuName">ReadOn Guest</strong><small id="roMenuStatus">Guest mode</small></div></div><div class="ro-menu-links"><a href="/"><i data-lucide="house"></i><span>Home</span></a><a href="/#readonAppSections"><i data-lucide="book-open"></i><span>Explore</span></a><a href="/news.html"><i data-lucide="newspaper"></i><span>News Portal</span></a><a href="/?section=job"><i data-lucide="briefcase-business"></i><span>Job</span></a><a href="/#ebooks"><i data-lucide="book-open"></i><span>E-Book Library</span></a><a href="/mistry-lagbe/"><i data-lucide="wrench"></i><span>Mistry Lagbe</span></a><a href="/kotha"><i data-lucide="messages-square"></i><span>Kotha Chat</span></a><a href="/#writers" id="roMenuWriterLink"><i data-lucide="users-round"></i><span>Writer Profiles</span></a><button id="roMenuPolicy" type="button"><i data-lucide="shield-check"></i><span>Policy & ReadOn Info</span></button><a href="/profile.html" id="roMenuProfileLink"><i data-lucide="user-round"></i><span>My Profile</span></a><button id="roMenuLanguage" type="button"><i data-lucide="languages"></i><span>Language</span></button><button id="roMenuTheme" type="button"><i data-lucide="moon"></i><span>Appearance</span></button></div><div class="ro-menu-divider"></div><label class="ro-menu-setting"><span>App click sound</span><input id="readonAppSoundToggle" type="checkbox"></label><button id="readonAppSignInAgain" class="ro-menu-action" type="button">Account Login</button><button id="readonAppLogout" class="ro-menu-action ro-menu-logout" type="button" hidden>Logout</button>';
const headActions=document.querySelector(".topbar .head-actions");
if(headActions){headActions.append(settings);headActions.append(panel);}
else document.body.append(settings,panel);
const profile=document.createElement("a");
profile.id="readonAppProfile";profile.href="/profile.html";profile.setAttribute("aria-label","My profile and active status");profile.innerHTML='<span class="ro-profile-avatar"><img alt="Profile"><i class="ro-profile-online" aria-label="Active"></i></span><span class="ro-profile-copy"><strong class="ro-profile-name">My Profile</strong><small class="ro-profile-status" aria-label="Online"><i data-lucide="circle-dot"></i></small></span>';
if(headActions)headActions.insertBefore(profile,settings);
const soundKey="readon_app_click_sound";
const soundOn=()=>localStorage.getItem(soundKey)!=="off";
panel.querySelector("#readonAppSoundToggle").checked=soundOn();
settings.addEventListener("click",()=>{panel.hidden=!panel.hidden;document.documentElement.classList.toggle("ro-app-menu-open",!panel.hidden);document.body.style.overflow=panel.hidden?"":"hidden";if(!panel.hidden&&window.lucide)window.lucide.createIcons({root:panel});});
panel.querySelector(".ro-menu-head").insertAdjacentHTML("afterbegin",'<button type="button" id="roMenuBack" aria-label="Close menu">Back</button>');
panel.querySelector("#roMenuBack").addEventListener("click",()=>{panel.hidden=true;document.documentElement.classList.remove("ro-app-menu-open");document.body.style.overflow="";});
const policyPanel=document.createElement("section");
policyPanel.className="ro-app-policy-panel";
policyPanel.hidden=true;
policyPanel.innerHTML='<div class="ro-app-policy-head"><button type="button" id="roPolicyBack">Back</button><h2>Policy & ReadOn Info</h2></div><div id="roPolicyContent"></div>';
document.body.appendChild(policyPanel);
panel.querySelector("#roMenuPolicy").addEventListener("click",()=>{
 const footer=document.querySelector("#siteFooter");
 const target=policyPanel.querySelector("#roPolicyContent");
 target.replaceChildren();
 if(footer){const copy=footer.cloneNode(true);copy.removeAttribute("id");target.appendChild(copy);}
 panel.hidden=true;policyPanel.hidden=false;document.documentElement.classList.remove("ro-app-menu-open");document.body.style.overflow="hidden";
});
policyPanel.querySelector("#roPolicyBack").addEventListener("click",()=>{policyPanel.hidden=true;document.body.style.overflow="";});

panel.querySelector("#readonAppSoundToggle").addEventListener("change",e=>localStorage.setItem(soundKey,e.target.checked?"on":"off"));
panel.querySelector("#roMenuLanguage").addEventListener("click",()=>{const b=document.getElementById("langBtn");if(b)b.click();localStorage.setItem("readon_app_language",localStorage.getItem("knowledge_lang")||"en");panel.hidden=true;document.documentElement.classList.remove("ro-app-menu-open");document.body.style.overflow="";});
panel.querySelector("#roMenuTheme").addEventListener("click",()=>{const b=document.getElementById("themeToggleBtn");if(b)b.click();panel.hidden=true;document.documentElement.classList.remove("ro-app-menu-open");document.body.style.overflow="";});
panel.querySelector("#readonAppSignInAgain").addEventListener("click",()=>{panel.hidden=true;document.documentElement.classList.remove("ro-app-menu-open");showGate();});
panel.querySelector("#readonAppLogout").addEventListener("click",async()=>{
 const b=panel.querySelector("#readonAppLogout");b.disabled=true;b.textContent="Logout হচ্ছে...";
 try{const r=await fetch("/api/logout",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},cache:"no-store"});if(!r.ok)throw Error();setGuestMode(false);hideGate();panel.hidden=true;location.reload();}
 catch(_){b.disabled=false;b.textContent="Logout";alert("Logout সম্পন্ন হয়নি। আবার চেষ্টা করুন।");}
});
let audioContext=null,lastSound=0;
document.addEventListener("click",e=>{
 if(!soundOn()||e.target.closest("#readonAppAuthGate")||e.target.closest("#readonAppSettingsPanel"))return;
 const target=e.target.closest("button,a,[role=button],input[type=submit]");if(!target)return;
 const now=Date.now();if(now-lastSound<90)return;lastSound=now;
 try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;if(!audioContext)audioContext=new C();if(audioContext.state==="suspended")audioContext.resume();const o=audioContext.createOscillator(),g=audioContext.createGain();o.type="sine";o.frequency.value=740;g.gain.setValueAtTime(.0001,audioContext.currentTime);g.gain.exponentialRampToValueAtTime(.025,audioContext.currentTime+.008);g.gain.exponentialRampToValueAtTime(.0001,audioContext.currentTime+.055);o.connect(g);g.connect(audioContext.destination);o.start();o.stop(audioContext.currentTime+.06);}catch(_){}
},true);
const gate=document.createElement("div");gate.id="readonAppAuthGate";gate.hidden=true;
gate.innerHTML='<div class="ro-app-auth-card"><div class="ro-app-auth-brand"><img src="/Favicon.png" alt="ReadOn"><h1>ReadOn</h1></div><p class="ro-app-auth-sub">আপনার ReadOn account দিয়ে প্রবেশ করুন</p><form id="roAppLoginForm"><input id="roAppEmail" type="email" autocomplete="username" placeholder="ইমেইল ঠিকানা" required><input id="roAppPassword" type="password" autocomplete="current-password" placeholder="পাসওয়ার্ড" required><button id="roAppLoginButton" type="submit">Login করুন</button></form><div id="roAppGoogleMount" class="ro-app-auth-google" style="display:flex;justify-content:center;align-items:center;min-height:44px;margin-top:9px"></div><button id="roAppGuestButton" class="ro-app-auth-secondary" type="button" style="width:100%;margin-top:9px">Guest হিসেবে শুধু Article পড়ুন</button><button id="roAppRegisterButton" class="ro-app-auth-secondary" type="button" style="width:100%;margin-top:9px">Create Account</button><div id="roAppGoogleRegister" hidden><p class="ro-app-auth-sub">নতুন account-এর ধরন নির্বাচন করে তথ্য জমা দিন। Admin অনুমোদনের পর account সক্রিয় হবে।</p><form id="roAppGoogleRegisterForm"><input id="roAppGoogleName" maxlength="100" placeholder="পূর্ণ নাম" required><select id="roAppGoogleType" required><option value="">Account Type নির্বাচন করুন</option><option value="reader">Reader / পাঠক</option><option value="writer">Writer / লেখক</option><option value="other">Other / অন্যান্য</option></select><input id="roAppGoogleFather" maxlength="100" placeholder="পিতার নাম" required><textarea id="roAppGoogleAddress" maxlength="500" placeholder="বর্তমান ঠিকানা" required></textarea><input id="roAppGooglePhone" type="tel" maxlength="25" placeholder="মোবাইল নম্বর" required><button id="roAppGoogleRegisterSubmit" type="submit">Registration Request পাঠান</button><button id="roAppGoogleRegisterCancel" class="ro-app-auth-secondary" type="button">ফিরে যান</button></form></div><p id="roAppAuthStatus" class="ro-app-auth-status" role="status"></p><p class="ro-app-auth-foot">নতুন account Main Admin-এর অনুমোদনের পর সক্রিয় হবে।</p></div>';
document.body.appendChild(gate);
let pendingGoogleCredential="",googleButtonReady=false;
function showGate(){gate.hidden=false;panel.hidden=true;document.documentElement.classList.add("ro-app-auth-open");document.documentElement.classList.remove("ro-app-menu-open");document.body.style.overflow="hidden";}
function renderGuestMenu(){profile.hidden=true;panel.querySelector("#roMenuName").textContent="Guest Reader";panel.querySelector("#roMenuStatus").textContent="Guest mode";panel.querySelector(".ro-menu-avatar").src="/Favicon.png";panel.querySelector("#readonAppSignInAgain").hidden=false;panel.querySelector("#readonAppSignInAgain").textContent="Account Login";panel.querySelector("#readonAppLogout").hidden=true;document.documentElement.classList.add("ro-app-guest");if(window.__readonRenderSections)window.__readonRenderSections();}
gate.querySelector("#roAppGuestButton").addEventListener("click",()=>{setGuestMode(true);hideGate();renderGuestMenu();});
function hideGate(){gate.hidden=true;document.documentElement.classList.remove("ro-app-auth-open");document.body.style.overflow="";document.documentElement.classList.add("ro-app-ready");}
function status(message,color="#b42318"){const s=gate.querySelector("#roAppAuthStatus");s.style.color=color;s.textContent=message;}
async function refreshProfile(){
 if(isGuestMode()){renderGuestMenu();return false;}
 try{const r=await fetch("/api/me",{credentials:"include",cache:"no-store"});const d=await r.json();if(!d.user){profile.hidden=true;panel.querySelector("#roMenuName").textContent="ReadOn Guest";panel.querySelector("#roMenuStatus").textContent="● Guest mode";panel.querySelector(".ro-menu-avatar").src="/Favicon.png";panel.querySelector("#readonAppSignInAgain").hidden=false;panel.querySelector("#readonAppLogout").hidden=true;const register=document.getElementById("showRegistrationBtn");if(register)register.style.display="";return false;}
 const register=document.getElementById("showRegistrationBtn");if(register)register.style.display="none";
 const u=d.user,name=u.display_name||u.name||u.email||"ReadOn User",photo=u.photo_url||u.avatar_url||"/Favicon.png";window.__readonAppUserId=String(u.id||u.user_id||u.email||"member");
 profile.hidden=false;profile.querySelector(".ro-profile-name").textContent=name;
 const img=profile.querySelector("img");img.src=photo;img.alt=name;
 panel.querySelector("#roMenuName").textContent=name;panel.querySelector("#roMenuStatus").textContent="Online";
 panel.querySelector(".ro-menu-avatar").src=photo;panel.querySelector("#readonAppSignInAgain").hidden=true;panel.querySelector("#readonAppLogout").hidden=false;
 if(window.lucide)window.lucide.createIcons({root:profile});return true;
 }catch(_){profile.hidden=true;panel.querySelector("#roMenuName").textContent="ReadOn Guest";panel.querySelector("#roMenuStatus").textContent="● Guest mode";panel.querySelector("#readonAppSignInAgain").hidden=false;panel.querySelector("#readonAppLogout").hidden=true;return false;}
}
async function checkSession(){try{const r=await fetch("/api/me",{credentials:"include",cache:"no-store"});const d=await r.json();if(d.user){setGuestMode(false);hideGate();await refreshProfile();return true;}if(isGuestMode()){hideGate();renderGuestMenu();return false;}profile.hidden=true;showGate();return false;}catch(_){if(isGuestMode()){hideGate();renderGuestMenu();return false;}showGate();return false;}}
gate.querySelector("#roAppLoginForm").addEventListener("submit",async e=>{
 e.preventDefault();const b=gate.querySelector("#roAppLoginButton");b.disabled=true;status("Login হচ্ছে...","#66766b");
 try{const r=await fetch("/api/login",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:gate.querySelector("#roAppEmail").value.trim(),password:gate.querySelector("#roAppPassword").value})});const d=await r.json();if(!r.ok)throw Error(d.error||"Login করা যায়নি");setGuestMode(false);hideGate();location.reload();}
 catch(err){status(err.message);}finally{b.disabled=false;}
});
gate.querySelector("#roAppRegisterButton").addEventListener("click",()=>{const b=document.getElementById("showRegistrationBtn");hideGate();if(b)b.click();else location.href="/register.html";});
gate.querySelector("#roAppGoogleRegisterCancel").addEventListener("click",()=>{gate.querySelector("#roAppGoogleRegister").hidden=true;gate.querySelector("#roAppLoginForm").hidden=false;gate.querySelector("#roAppGoogleMount").hidden=false;gate.querySelector("#roAppRegisterButton").hidden=false;pendingGoogleCredential="";status("");});
gate.querySelector("#roAppGoogleRegisterForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!pendingGoogleCredential)return status("Google account আবার নির্বাচন করুন।");
 const b=gate.querySelector("#roAppGoogleRegisterSubmit");b.disabled=true;status("Registration Request জমা হচ্ছে...","#66766b");
 try{
  const data={credential:pendingGoogleCredential,full_name:gate.querySelector("#roAppGoogleName").value.trim(),account_type:gate.querySelector("#roAppGoogleType").value,father_name:gate.querySelector("#roAppGoogleFather").value.trim(),address:gate.querySelector("#roAppGoogleAddress").value.trim(),phone:gate.querySelector("#roAppGooglePhone").value.trim()};
  const r=await fetch("/api/auth/google/register",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});const d=await r.json();if(!r.ok)throw Error(d.error||"Registration হয়নি");
  gate.querySelector("#roAppGoogleRegister").hidden=true;status("আপনার আবেদন জমা হয়েছে। Main Admin অনুমোদনের পর Login করতে পারবেন।","#16845b");pendingGoogleCredential="";
 }catch(err){status(err.message);}finally{b.disabled=false;}
});
function setupGoogleButton(){
 const mount=gate.querySelector("#roAppGoogleMount");
 const render=()=>{try{window.google.accounts.id.initialize({client_id:CLIENT_ID,callback:async x=>{
  status("Google account যাচাই হচ্ছে...","#66766b");
  try{
   const r=await fetch("/api/auth/google",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({credential:x.credential})});const d=await r.json();
   if(r.ok){setGuestMode(false);hideGate();location.reload();return;}
   if(r.status===404){
    pendingGoogleCredential=x.credential;
    let claims={};try{claims=JSON.parse(atob(x.credential.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));}catch(_){}
    gate.querySelector("#roAppGoogleName").value=claims.name||claims.given_name||"";
    gate.querySelector("#roAppGoogleRegister").hidden=false;gate.querySelector("#roAppLoginForm").hidden=true;mount.hidden=true;gate.querySelector("#roAppRegisterButton").hidden=true;
    status("এই Google email-এ ReadOn account নেই। নতুন account-এর তথ্য দিন।","#0e6545");return;
   }
   throw Error(d.error||"Google login failed");
  }catch(err){status(err.message);}
 }});window.google.accounts.id.renderButton(mount,{theme:"outline",size:"large",shape:"pill",width:280,text:"continue_with",locale:"en"});googleButtonReady=true;}
 catch(_){status("Google sign-in এই WebView-এ সমর্থিত নয়।");}};
 if(window.google?.accounts?.id){if(!googleButtonReady)render();return;}
 status("Google sign-in লোড হচ্ছে...","#66766b");const s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";s.async=true;s.onload=render;s.onerror=()=>status("Google sign-in লোড হয়নি।");document.head.appendChild(s);
}
setupGoogleButton();
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{checkSession().finally(()=>{window.__READON_NATIVE_APP_READY__=true;});},{once:true});else checkSession().finally(()=>{window.__READON_NATIVE_APP_READY__=true;});
})();