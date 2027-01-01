(function(){
  "use strict";
  if(window.__READON_NATIVE_APP__)return;
  window.__READON_NATIVE_APP__=true;
  document.documentElement.classList.add("readon-native-app");
  const CLIENT_ID="953658301028-83d9utv592n0ut2pbq665ead970igfch.apps.googleusercontent.com";
  const css=document.createElement("style");
  css.textContent=`
    html.readon-native-app,html.readon-native-app body{min-height:100%;overscroll-behavior-y:contain}
    html.readon-native-app body{padding-bottom:env(safe-area-inset-bottom)}
    #readonAppAuthGate{position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;overflow:auto;padding:calc(22px + env(safe-area-inset-top)) 18px calc(22px + env(safe-area-inset-bottom));background:radial-gradient(circle at 50% 0%,#1b8058 0,#0d2d20 48%,#101713 100%);font-family:Inter,'Hind Siliguri',sans-serif}
    #readonAppAuthGate[hidden]{display:none}
    #readonAppAuthGate .ro-app-auth-card{width:min(420px,100%);padding:26px 22px;border:1px solid #ffffff20;border-radius:24px;background:#fafffb;box-shadow:0 24px 80px #0005;color:#17251d}
    #readonAppAuthGate .ro-app-auth-brand{display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:12px}
    #readonAppAuthGate .ro-app-auth-brand img{width:46px;height:46px;object-fit:contain}
    #readonAppAuthGate h1{margin:0;text-align:center;font-size:24px;line-height:1.3}
    #readonAppAuthGate .ro-app-auth-sub{margin:8px 0 20px;text-align:center;color:#66766b;font-size:13px;line-height:1.6}
    #readonAppAuthGate form{display:grid;gap:10px}
    #readonAppAuthGate input{width:100%;height:48px;box-sizing:border-box;padding:0 14px;border:1px solid #d8e5dc;border-radius:12px;background:#fff;color:#17251d;font:14px Inter,'Hind Siliguri',sans-serif;outline-color:#16845b}
    #readonAppAuthGate button{min-height:46px;border:0;border-radius:12px;background:#16845b;color:#fff;font:700 14px Inter,'Hind Siliguri',sans-serif;cursor:pointer}
    #readonAppAuthGate button:disabled{opacity:.6}
    #readonAppAuthGate .ro-app-auth-secondary{background:#e9f5ed;color:#0e6545}
    #readonAppAuthGate .ro-app-auth-google{width:100%;margin-top:10px;border:1px solid #d8e5dc;background:#fff;color:#25372d}
    #readonAppAuthGate .ro-app-auth-status{min-height:20px;margin:7px 0 0;color:#b42318;text-align:center;font-size:12px;line-height:1.5}
    #readonAppAuthGate .ro-app-auth-foot{margin:14px 0 0;text-align:center;color:#77867c;font-size:11px;line-height:1.5}
    #readonAppSettings{position:fixed;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:2147483000;width:46px;height:46px;border:1px solid #cfe2d4;border-radius:50%;background:#fff;color:#0e6545;box-shadow:0 5px 20px #102c1d30;font-size:19px}
    #readonAppSettingsPanel{position:fixed;right:14px;bottom:calc(70px + env(safe-area-inset-bottom));z-index:2147483001;width:min(290px,calc(100vw - 28px));padding:16px;border:1px solid #dce8df;border-radius:16px;background:#fff;color:#17251d;box-shadow:0 12px 36px #102c1d30;font:13px Inter,'Hind Siliguri',sans-serif}
    #readonAppSettingsPanel[hidden]{display:none}
    #readonAppSettingsPanel label{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:12px 0}
    #readonAppSettingsPanel input{width:20px;height:20px;accent-color:#16845b}
    #readonAppSettingsPanel button{width:100%;min-height:40px;margin-top:5px;border:0;border-radius:10px;background:#e9f5ed;color:#0e6545;font-weight:700}
    @media(max-height:620px){#readonAppAuthGate{place-items:start center}#readonAppAuthGate .ro-app-auth-card{padding:18px 18px;border-radius:18px}#readonAppAuthGate .ro-app-auth-sub{margin:5px 0 12px}}
  `;
  document.head.appendChild(css);
  const settings=document.createElement("button");
  settings.id="readonAppSettings";settings.type="button";settings.textContent="⚙";settings.setAttribute("aria-label","App settings");
  const panel=document.createElement("section");
  panel.id="readonAppSettingsPanel";panel.hidden=true;
  panel.innerHTML='<strong>ReadOn App Settings</strong><label><span>App click sound</span><input id="readonAppSoundToggle" type="checkbox"></label><button id="readonAppSignInAgain" type="button">Account Login</button><button id="readonAppLogout" type="button" style="background:#fff0ed;color:#b42318">Logout</button>';
  document.body.append(settings,panel);
  const soundKey="readon_app_click_sound";
  const soundOn=()=>localStorage.getItem(soundKey)!=="off";
  panel.querySelector("#readonAppSoundToggle").checked=soundOn();
  settings.addEventListener("click",()=>{panel.hidden=!panel.hidden;});
  panel.querySelector("#readonAppSoundToggle").addEventListener("change",e=>localStorage.setItem(soundKey,e.target.checked?"on":"off"));
  panel.querySelector("#readonAppSignInAgain").addEventListener("click",()=>{panel.hidden=true;showGate();});
  panel.querySelector("#readonAppLogout").addEventListener("click",async()=>{
    const button=panel.querySelector("#readonAppLogout");
    button.disabled=true;button.textContent="Logout হচ্ছে...";
    try{
      await fetch("/api/logout",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},cache:"no-store"});
      hideGate();panel.hidden=true;location.reload();
    }catch(_){
      button.disabled=false;button.textContent="Logout";
      alert("Logout সম্পন্ন হয়নি। আবার চেষ্টা করুন।");
    }
  });
  let audioContext=null,lastSound=0;
  document.addEventListener("click",e=>{
    if(!soundOn()||e.target.closest("#readonAppAuthGate")||e.target.closest("#readonAppSettingsPanel"))return;
    const target=e.target.closest("button,a,[role=button],input[type=submit]");
    if(!target)return;
    const now=Date.now();if(now-lastSound<90)return;lastSound=now;
    try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;if(!audioContext)audioContext=new C();if(audioContext.state==="suspended")audioContext.resume();const o=audioContext.createOscillator(),g=audioContext.createGain();o.type="sine";o.frequency.value=740;g.gain.setValueAtTime(.0001,audioContext.currentTime);g.gain.exponentialRampToValueAtTime(.025,audioContext.currentTime+.008);g.gain.exponentialRampToValueAtTime(.0001,audioContext.currentTime+.055);o.connect(g);g.connect(audioContext.destination);o.start();o.stop(audioContext.currentTime+.06);}catch(_){}
  },true);
  const gate=document.createElement("div");gate.id="readonAppAuthGate";gate.hidden=true;
  gate.innerHTML='<div class="ro-app-auth-card"><div class="ro-app-auth-brand"><img src="/Favicon.png" alt="ReadOn"><h1>ReadOn</h1></div><p class="ro-app-auth-sub">আপনার ReadOn account দিয়ে প্রবেশ করুন</p><form id="roAppLoginForm"><input id="roAppEmail" type="email" autocomplete="username" placeholder="ইমেইল ঠিকানা" required><input id="roAppPassword" type="password" autocomplete="current-password" placeholder="পাসওয়ার্ড" required><button id="roAppLoginButton" type="submit">Login করুন</button></form><div id="roAppGoogleMount" class="ro-app-auth-google" style="display:flex;justify-content:center;align-items:center;min-height:46px;margin-top:10px"></div><button id="roAppRegisterButton" class="ro-app-auth-secondary" type="button" style="width:100%;margin-top:10px">Create Account</button><p id="roAppAuthStatus" class="ro-app-auth-status" role="status"></p><p class="ro-app-auth-foot">নতুন account Admin approval-এর পর সক্রিয় হবে।</p></div>';
  document.body.appendChild(gate);
  function showGate(){gate.hidden=false;panel.hidden=true;}
  function hideGate(){gate.hidden=true;}
  async function checkSession(){try{const r=await fetch("/api/me",{credentials:"include",cache:"no-store"});const d=await r.json();if(d.user){hideGate();return true;}showGate();return false;}catch(_){showGate();return false;}}
  gate.querySelector("#roAppLoginForm").addEventListener("submit",async e=>{
    e.preventDefault();const button=gate.querySelector("#roAppLoginButton"),status=gate.querySelector("#roAppAuthStatus");button.disabled=true;status.style.color="#66766b";status.textContent="Login হচ্ছে...";
    try{const r=await fetch("/api/login",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:gate.querySelector("#roAppEmail").value.trim(),password:gate.querySelector("#roAppPassword").value})});const d=await r.json();if(!r.ok)throw Error(d.error||"Login করা যায়নি");hideGate();location.reload();}catch(err){status.style.color="#b42318";status.textContent=err.message;}finally{button.disabled=false;}
  });
  gate.querySelector("#roAppRegisterButton").addEventListener("click",()=>{hideGate();const b=document.getElementById("showRegistrationBtn");if(b)b.click();else location.href="/";});
  let googleButtonReady=false;
  function setupGoogleButton(){
    const status=gate.querySelector("#roAppAuthStatus"),mount=gate.querySelector("#roAppGoogleMount");
    const render=()=>{try{window.google.accounts.id.initialize({client_id:CLIENT_ID,callback:async x=>{status.style.color="#66766b";status.textContent="Google account যাচাই হচ্ছে...";try{const r=await fetch("/api/auth/google",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({credential:x.credential})});const d=await r.json();if(!r.ok)throw Error(d.error||"Google login failed");hideGate();location.reload();}catch(err){status.style.color="#b42318";status.textContent=err.message;}}});window.google.accounts.id.renderButton(mount,{theme:"outline",size:"large",shape:"pill",width:280,text:"continue_with",locale:"bn"});googleButtonReady=true;}catch(err){status.style.color="#b42318";status.textContent="Google sign-in এই WebView-এ সমর্থিত নয়।";}};
    if(window.google?.accounts?.id){if(!googleButtonReady)render();return;}
    status.style.color="#66766b";status.textContent="Google sign-in লোড হচ্ছে...";
    const s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";s.async=true;s.onload=render;s.onerror=()=>{status.style.color="#b42318";status.textContent="Google sign-in লোড হয়নি।";};document.head.appendChild(s);
  }
  setupGoogleButton();
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",checkSession,{once:true});else checkSession();
})();