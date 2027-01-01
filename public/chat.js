(() => {
  if (document.getElementById("readonLiveChat")) return;
  const root = document.createElement("div");
  root.id = "readonLiveChat";
  root.innerHTML = `
    <button class="ro-chat-launch" id="roChatLaunch" type="button" aria-label="Open live chat"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6.5A7.5 7.5 0 1 1 20 11.5Z"/></svg><span>Live Chat</span></button>
    <section class="ro-chat-panel" id="roChatPanel" aria-label="ReadOn Live Chat" aria-hidden="true">
      <header class="ro-chat-head"><div><strong>ReadOn Support</strong><small><i></i> সাধারণত দ্রুত উত্তর দেওয়া হয়</small></div><button id="roChatClose" type="button" aria-label="Close chat">×</button></header>
      <div class="ro-chat-welcome"><b>আসসালামু আলাইকুম!</b><span>কীভাবে সাহায্য করতে পারি? আপনার মেসেজ লিখুন।</span></div>
      <div class="ro-chat-messages" id="roChatMessages" aria-live="polite"><p class="ro-chat-loading">Chat লোড হচ্ছে...</p></div>
      <form class="ro-chat-form" id="roChatForm"><input id="roChatName" maxlength="80" placeholder="আপনার নাম (ঐচ্ছিক)" aria-label="Your name"><div><textarea id="roChatInput" maxlength="4000" rows="1" placeholder="মেসেজ লিখুন..." required aria-label="Message"></textarea><button type="submit" aria-label="Send message"><svg viewBox="0 0 24 24"><path d="m21 3-7.5 18-3.5-7-7-3.5L21 3Z"/><path d="M10 14 21 3"/></svg></button></div><small id="roChatStatus" role="status">Enter চাপলে মেসেজ পাঠানো হবে</small></form>
    </section>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  const launch=$("#roChatLaunch"), panel=$("#roChatPanel"), list=$("#roChatMessages"), form=$("#roChatForm"), input=$("#roChatInput"), status=$("#roChatStatus");
  let busy=false, timer=null, lastCount=-1;
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function open(){panel.classList.add("open");panel.setAttribute("aria-hidden","false");launch.classList.add("hidden");input.focus();load();}
  function close(){panel.classList.remove("open");panel.setAttribute("aria-hidden","true");launch.classList.remove("hidden");}
  function draw(messages){
    const count=messages.length;
    if(count!==lastCount){list.innerHTML=messages.map(m=>'<div class="ro-chat-bubble '+(m.sender==="visitor"?"mine":"theirs")+'"><p>'+esc(m.message).replace(/\n/g,"<br>")+'</p><time>'+esc(m.created_at?new Date(m.created_at.replace(" ","T")+"Z").toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):"")+'</time></div>').join("") || '<p class="ro-chat-empty">আপনার মেসেজ এখানে দেখা যাবে।</p>';list.scrollTop=list.scrollHeight;lastCount=count;}
  }
  async function request(url,opts){const r=await fetch(url,{credentials:"same-origin",cache:"no-store",...opts,headers:{"content-type":"application/json",...(opts?.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Chat সংযোগ পাওয়া যাচ্ছে না।");return d;}
  async function load(){try{const d=await request("/api/chat/session");draw(d.messages||[]);status.textContent="আপনার মেসেজ পাঠান";}catch(e){status.textContent=e.message;}}
  launch.addEventListener("click",open);$("#roChatClose").addEventListener("click",close);
  form.addEventListener("submit",async e=>{e.preventDefault();const message=input.value.trim();if(!message||busy)return;busy=true;const btn=form.querySelector("button");btn.disabled=true;status.textContent="পাঠানো হচ্ছে...";try{await request("/api/chat/messages",{method:"POST",body:JSON.stringify({message,name:$("#roChatName").value.trim()})});input.value="";await load();}catch(err){status.textContent=err.message;}finally{busy=false;btn.disabled=false;input.focus();}});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&panel.classList.contains("open"))load();});
  timer=setInterval(()=>{if(!document.hidden)load();},3500);
  window.addEventListener("pagehide",()=>clearInterval(timer));
})();