(function(){
"use strict";
if(window.__READON_NATIVE_APP__)return;
window.__READON_NATIVE_APP__=true;
document.documentElement.classList.add("readon-native-app");

const appHome = document.querySelector("#home");
const heroSection = appHome?.querySelector(".hero");
if (heroSection && !document.getElementById("readonAppSections")) {
 const section=document.createElement("section");
 section.id="readonAppSections";
 section.innerHTML='<div class="ro-app-section-head"><span class="ro-app-kicker">READON DISCOVER</span><h2>আপনার পছন্দের বিভাগ</h2><p>বিভাগ নির্বাচন করে লেখা, সংবাদ ও আপডেট পড়ুন।</p></div><div class="ro-app-section-tabs" id="roAppSectionTabs"></div><div class="ro-app-section-content" id="roAppSectionContent"><div class="ro-app-loading">কনটেন্ট লোড হচ্ছে...</div></div>';
 heroSection.insertAdjacentElement("afterend",section);
 const appStyle=document.createElement("style");
 appStyle.textContent=`
 html.readon-native-app #categories,html.readon-native-app #latest{display:none!important}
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
 let currentType="article",currentCategory="all",contentPosts=[],contentCategories=[];
 const escApp=value=>String(value||"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
 const typeOf=p=>p.post_type||((Number(p.is_news)||p.is_news===true||p.is_news==="1")?"news":"article");
 function render(){
  const available=Object.keys(sectionInfo);
  if(!available.length){tabs.innerHTML="";content.innerHTML='<div class="ro-app-loading">এখনো কোনো কনটেন্ট প্রকাশিত হয়নি।</div>';return;}
  if(!available.includes(currentType))currentType=available[0];
  tabs.innerHTML=available.map(type=>'<button type="button" class="ro-app-section-tab '+(type===currentType?"active":"")+'" data-app-type="'+type+'"><i data-lucide="'+sectionInfo[type].icon+'"></i><span>'+sectionInfo[type].label+'</span></button>').join("");
  const rows=contentPosts.filter(p=>typeOf(p)===currentType);
  const cats=[...new Set([...contentCategories.filter(x=>x.content_type===currentType).map(x=>String(x.name||"").trim()),...rows.map(p=>String(p.category||"").trim())].filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  if(currentCategory!=="all"&&!cats.includes(currentCategory))currentCategory="all";
  const filtered=rows.filter(p=>currentCategory==="all"||p.category===currentCategory);
  const chips=['<button type="button" class="'+(currentCategory==="all"?"active":"")+'" data-app-category="all">সব</button>',...cats.map(c=>'<button type="button" class="'+(currentCategory===c?"active":"")+'" data-app-category="'+escApp(c)+'">'+escApp(c)+'</button>')].join("");
  content.innerHTML='<div class="ro-app-content-categories">'+chips+'</div><div class="ro-app-content-grid">'+(filtered.length?filtered.map(p=>{
   const title=(localStorage.getItem("knowledge_lang")==="en"?(p.title_en||p.title_bn):(p.title_bn||p.title_en))||"ReadOn";
   const img=p.image?'<img src="'+escApp(window.ReadOnImage?window.ReadOnImage(p.image,600):p.image)+'" alt="'+escApp(title)+'" loading="lazy">':'<img src="/Favicon.png" alt="ReadOn">';
   return '<article class="ro-app-content-card" role="link" tabindex="0" data-app-post-url="/article.html?slug='+encodeURIComponent(p.slug||"")+'">'+img+'<div class="ro-app-content-card-body"><small>'+escApp(p.category||sectionInfo[currentType].label)+'</small><h3>'+escApp(title)+'</h3>'+ (typeof reactionMarkup==="function"?reactionMarkup(p):"")+'</div></article>';
  }).join(""):'<div class="ro-app-loading">এই বিভাগে এখনো কোনো প্রকাশনা নেই।</div>')+'</div>';
  if(window.lucide)window.lucide.createIcons({root:section});
 }
 tabs.addEventListener("click",e=>{const b=e.target.closest("[data-app-type]");if(!b)return;currentType=b.dataset.appType;currentCategory="all";render();});
 content.addEventListener("click",e=>{
  const chip=e.target.closest("[data-app-category]");if(chip){currentCategory=chip.dataset.appCategory;render();return;}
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
  catch(_){content.innerHTML='<div class="ro-app-loading">কনটেন্ট লোড করা যায়নি। আবার চেষ্টা করুন।</div>';}
 };
 loadContent();
}

const CLIENT_ID="953658301028-83d9utv592n0ut2pbq665ead970igfch.apps.googleusercontent.com";
const css=document.createElement("style");
css.textContent=`
html.readon-native-app,html.readon-native-app body{min-height:100%;overscroll-behavior-y:contain}
html.readon-native-app body{padding-bottom:calc(12px + env(safe-area-inset-bottom))}
html.readon-native-app .topbar{min-height:58px!important;padding:7px 12px!important;gap:8px!important;position:sticky!important;top:0!important;z-index:1000!important}
html.readon-native-app .topbar .brand{gap:7px!important;font-size:17px!important}
html.readon-native-app .topbar .brand small{font-size:9px!important}
html.readon-native-app .topbar .head-actions{gap:6px!important}
html.readon-native-app .topbar nav{max-height:calc(100dvh - 70px);overflow:auto}
html.readon-native-app #readonAppProfile[hidden]{display:none!important}
html.readon-native-app #readonAppProfile{display:flex;align-items:center;gap:7px;max-width:150px;min-width:0;padding:4px 8px 4px 4px;border:1px solid #d5e3d9;border-radius:24px;background:#fff;color:#17251d;text-decoration:none;font:650 11px Inter,'Hind Siliguri',sans-serif}
html.readon-native-app #readonAppProfile img{width:30px;height:30px;flex:0 0 30px;border-radius:50%;object-fit:cover;background:#eaf7ef}
html.readon-native-app #readonAppProfile span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
html.readon-native-app #readonAppMenu{width:37px;height:37px;display:grid;place-items:center;border:1px solid #d5e3d9;border-radius:11px;background:#fff;color:#0e6545;font-size:19px}
html.readon-native-app #readonAppSettingsPanel{position:fixed;top:65px;right:10px;bottom:auto;z-index:2147483001;width:min(300px,calc(100vw - 20px));padding:15px;border:1px solid #dce8df;border-radius:16px;background:#fff;color:#17251d;box-shadow:0 12px 36px #102c1d30;font:13px Inter,'Hind Siliguri',sans-serif}
html.readon-native-app #readonAppSettingsPanel[hidden]{display:none}
html.readon-native-app #readonAppSettingsPanel label{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:12px 0}
html.readon-native-app #readonAppSettingsPanel input{width:20px;height:20px;accent-color:#16845b}
html.readon-native-app #readonAppSettingsPanel button{width:100%;min-height:40px;margin-top:5px;border:0;border-radius:10px;background:#e9f5ed;color:#0e6545;font-weight:700}
html.readon-native-app #readonAppSettingsPanel .ro-logout{background:#fff0ed;color:#b42318}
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
html.readon-native-app .readon-footer{padding:20px 16px 12px!important}
html.readon-native-app .readon-footer-main{gap:14px!important}
html.readon-native-app .readon-footer-column p,html.readon-native-app .readon-footer-brand p{margin:7px 0!important}
html.readon-native-app .readon-footer-bottom{margin-top:15px!important;padding-top:12px!important;gap:7px!important}
html.readon-native-app main>.section,html.readon-native-app main>.writers-section,html.readon-native-app main>.services-section{padding-top:25px!important;padding-bottom:25px!important}
html.readon-native-app[data-theme="dark"] #readonAppProfile,html.readon-native-app[data-theme="dark"] #readonAppMenu{background:#14231a;color:#edf5ef;border-color:#385744}
html.readon-native-app[data-theme="dark"] #readonAppSettingsPanel{background:#14231a;color:#edf5ef;border-color:#385744}
html.readon-native-app[data-theme="dark"] #readonAppSettingsPanel button{background:#1d5037;color:#d9f8e5}
html.readon-native-app[data-theme="dark"] .post-card,html.readon-native-app[data-theme="dark"] .post-content,html.readon-native-app[data-theme="dark"] .reader-section,html.readon-native-app[data-theme="dark"] .article-wrap,html.readon-native-app[data-theme="dark"] .article-body,html.readon-native-app[data-theme="dark"] .profile-card,html.readon-native-app[data-theme="dark"] .registration-dialog{background:#14231a!important;color:#edf5ef!important;border-color:#345441!important}
html.readon-native-app[data-theme="dark"] .post-card-title,html.readon-native-app[data-theme="dark"] .post-content h3,html.readon-native-app[data-theme="dark"] .article-wrap h1,html.readon-native-app[data-theme="dark"] .article-wrap h2,html.readon-native-app[data-theme="dark"] .article-wrap strong{color:#f0f7f2!important}
html.readon-native-app[data-theme="dark"] .post-content p,html.readon-native-app[data-theme="dark"] .post-meta,html.readon-native-app[data-theme="dark"] .article-wrap p,html.readon-native-app[data-theme="dark"] .article-meta,html.readon-native-app[data-theme="dark"] .article-body{color:#d0ddd4!important}
html.readon-native-app[data-theme="dark"] .post-image,html.readon-native-app[data-theme="dark"] .empty-state{background:#1a3023!important}
html.readon-native-app[data-theme="dark"] .read-more,html.readon-native-app[data-theme="dark"] .article-back,html.readon-native-app[data-theme="dark"] .article-share-button{background:#1d5037!important;color:#d9f8e5!important;border-color:#45634f!important}
@media(max-width:600px){
 html.readon-native-app .topbar{min-height:54px!important;padding:6px 9px!important}
 html.readon-native-app .topbar .brand small{display:none!important}
 html.readon-native-app .topbar .brand-mark{width:29px!important;height:29px!important;min-width:29px!important}
 html.readon-native-app .topbar .head-actions{gap:5px!important}
 html.readon-native-app .topbar .head-actions #langBtn,html.readon-native-app .topbar .head-actions .admin-link{display:none!important}
 html.readon-native-app #readonAppProfile{max-width:116px;padding-right:6px}
 html.readon-native-app #readonAppProfile img{width:28px;height:28px;flex-basis:28px}
 html.readon-native-app .readon-footer-main{grid-template-columns:1fr 1fr!important}
 html.readon-native-app .readon-footer-brand{grid-column:1/-1}
 html.readon-native-app .readon-footer-bottom{display:flex;flex-direction:column;text-align:center}
 html.readon-native-app #readonLiveChat .ro-chat-launch{right:13px!important;bottom:calc(82px + env(safe-area-inset-bottom))!important}
}
@media(max-height:620px){html.readon-native-app #readonAppAuthGate{place-items:start center}html.readon-native-app .ro-app-auth-card{padding:16px;border-radius:18px}}
`;
document.head.appendChild(css);
const settings=document.createElement("button");
settings.id="readonAppMenu";settings.type="button";settings.textContent="⋮";settings.setAttribute("aria-label","App menu");
const panel=document.createElement("section");
panel.id="readonAppSettingsPanel";panel.hidden=true;
panel.innerHTML='<strong>ReadOn App Menu</strong><label><span>App click sound</span><input id="readonAppSoundToggle" type="checkbox"></label><button id="readonAppSignInAgain" type="button">Account Login</button><button id="readonAppLogout" class="ro-logout" type="button">Logout</button>';
const headActions=document.querySelector(".topbar .head-actions");
if(headActions){headActions.append(settings);headActions.append(panel);}
else document.body.append(settings,panel);
const profile=document.createElement("a");
profile.id="readonAppProfile";profile.href="/profile.html";profile.innerHTML='<img alt="Profile"><span>My Profile</span>';
if(headActions)headActions.insertBefore(profile,settings);
const soundKey="readon_app_click_sound";
const soundOn=()=>localStorage.getItem(soundKey)!=="off";
panel.querySelector("#readonAppSoundToggle").checked=soundOn();
settings.addEventListener("click",()=>{panel.hidden=!panel.hidden;});
document.addEventListener("click",e=>{if(!panel.hidden&&!panel.contains(e.target)&&e.target!==settings)panel.hidden=true;});
panel.querySelector("#readonAppSoundToggle").addEventListener("change",e=>localStorage.setItem(soundKey,e.target.checked?"on":"off"));
panel.querySelector("#readonAppSignInAgain").addEventListener("click",()=>{panel.hidden=true;showGate();});
panel.querySelector("#readonAppLogout").addEventListener("click",async()=>{
 const b=panel.querySelector("#readonAppLogout");b.disabled=true;b.textContent="Logout হচ্ছে...";
 try{const r=await fetch("/api/logout",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},cache:"no-store"});if(!r.ok)throw Error();hideGate();panel.hidden=true;location.reload();}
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
gate.innerHTML='<div class="ro-app-auth-card"><div class="ro-app-auth-brand"><img src="/Favicon.png" alt="ReadOn"><h1>ReadOn</h1></div><p class="ro-app-auth-sub">আপনার ReadOn account দিয়ে প্রবেশ করুন</p><form id="roAppLoginForm"><input id="roAppEmail" type="email" autocomplete="username" placeholder="ইমেইল ঠিকানা" required><input id="roAppPassword" type="password" autocomplete="current-password" placeholder="পাসওয়ার্ড" required><button id="roAppLoginButton" type="submit">Login করুন</button></form><div id="roAppGoogleMount" class="ro-app-auth-google" style="display:flex;justify-content:center;align-items:center;min-height:44px;margin-top:9px"></div><button id="roAppRegisterButton" class="ro-app-auth-secondary" type="button" style="width:100%;margin-top:9px">Create Account</button><div id="roAppGoogleRegister" hidden><p class="ro-app-auth-sub">নতুন account-এর ধরন নির্বাচন করে তথ্য জমা দিন। Admin অনুমোদনের পর account সক্রিয় হবে।</p><form id="roAppGoogleRegisterForm"><input id="roAppGoogleName" maxlength="100" placeholder="পূর্ণ নাম" required><select id="roAppGoogleType" required><option value="">Account Type নির্বাচন করুন</option><option value="reader">Reader / পাঠক</option><option value="writer">Writer / লেখক</option><option value="other">Other / অন্যান্য</option></select><input id="roAppGoogleFather" maxlength="100" placeholder="পিতার নাম" required><textarea id="roAppGoogleAddress" maxlength="500" placeholder="বর্তমান ঠিকানা" required></textarea><input id="roAppGooglePhone" type="tel" maxlength="25" placeholder="মোবাইল নম্বর" required><button id="roAppGoogleRegisterSubmit" type="submit">Registration Request পাঠান</button><button id="roAppGoogleRegisterCancel" class="ro-app-auth-secondary" type="button">ফিরে যান</button></form></div><p id="roAppAuthStatus" class="ro-app-auth-status" role="status"></p><p class="ro-app-auth-foot">নতুন account Main Admin-এর অনুমোদনের পর সক্রিয় হবে।</p></div>';
document.body.appendChild(gate);
let pendingGoogleCredential="",googleButtonReady=false;
function showGate(){gate.hidden=false;panel.hidden=true;}
function hideGate(){gate.hidden=true;}
function status(message,color="#b42318"){const s=gate.querySelector("#roAppAuthStatus");s.style.color=color;s.textContent=message;}
async function refreshProfile(){
 try{const r=await fetch("/api/me",{credentials:"include",cache:"no-store"});const d=await r.json();if(!d.user){profile.hidden=true;const register=document.getElementById("showRegistrationBtn");if(register)register.style.display="";return false;}
 const register=document.getElementById("showRegistrationBtn");if(register)register.style.display="none";
 const u=d.user;profile.hidden=false;profile.querySelector("span").textContent=u.display_name||u.email||"My Profile";
 const img=profile.querySelector("img");img.src=u.photo_url||"/Favicon.png";img.alt=u.display_name||"Profile";
 return true;
 }catch(_){profile.hidden=true;return false;}
}
async function checkSession(){try{const r=await fetch("/api/me",{credentials:"include",cache:"no-store"});const d=await r.json();if(d.user){hideGate();await refreshProfile();return true;}profile.hidden=true;showGate();return false;}catch(_){showGate();return false;}}
gate.querySelector("#roAppLoginForm").addEventListener("submit",async e=>{
 e.preventDefault();const b=gate.querySelector("#roAppLoginButton");b.disabled=true;status("Login হচ্ছে...","#66766b");
 try{const r=await fetch("/api/login",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:gate.querySelector("#roAppEmail").value.trim(),password:gate.querySelector("#roAppPassword").value})});const d=await r.json();if(!r.ok)throw Error(d.error||"Login করা যায়নি");hideGate();location.reload();}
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
   if(r.ok){hideGate();location.reload();return;}
   if(r.status===404){
    pendingGoogleCredential=x.credential;
    let claims={};try{claims=JSON.parse(atob(x.credential.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));}catch(_){}
    gate.querySelector("#roAppGoogleName").value=claims.name||claims.given_name||"";
    gate.querySelector("#roAppGoogleRegister").hidden=false;gate.querySelector("#roAppLoginForm").hidden=true;mount.hidden=true;gate.querySelector("#roAppRegisterButton").hidden=true;
    status("এই Google email-এ ReadOn account নেই। নতুন account-এর তথ্য দিন।","#0e6545");return;
   }
   throw Error(d.error||"Google login failed");
  }catch(err){status(err.message);}
 }});window.google.accounts.id.renderButton(mount,{theme:"outline",size:"large",shape:"pill",width:280,text:"continue_with",locale:"bn"});googleButtonReady=true;}
 catch(_){status("Google sign-in এই WebView-এ সমর্থিত নয়।");}};
 if(window.google?.accounts?.id){if(!googleButtonReady)render();return;}
 status("Google sign-in লোড হচ্ছে...","#66766b");const s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";s.async=true;s.onload=render;s.onerror=()=>status("Google sign-in লোড হয়নি।");document.head.appendChild(s);
}
setupGoogleButton();
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",checkSession,{once:true});else checkSession();
})();