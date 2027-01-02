const $ = s => document.querySelector(s);

let currentUser = null;
let posts = [];
let users = [];
let heroSlides = [];
let writerProfile = {};
let services = [];
let registrationRequests = [];

const permissionLabels = {
  dashboard_view: "Dashboard দেখা",
  article_write: "Article লেখা ও নিজের Article সম্পাদনা",
  article_view_all: "সবার Article দেখা",
  article_edit_all: "সবার Article সম্পাদনা",
  article_publish: "Article Publish করা",
  article_delete: "Article Delete করা",
  comments_view: "Comments দেখা",
  comments_moderate: "Comments Approve / Reject করা",
  comments_delete: "Comments Delete করা",
  comment_reply: "Comment Reply দেওয়ার অনুমতি",
  reviews_view: "Reviews দেখা",
  reviews_delete: "Reviews Delete করা",
  users_manage: "Users দেখা ও তৈরি করা",
  writer_profile_edit: "নিজের Writer Profile সম্পাদনা ও Photo পরিবর্তন",
  footer_manage: "Footer Management",
  settings_manage: "Settings Management"
};

const defaultPermissions = {
  article_write: true,
  comments_view: true,
  reviews_view: true
};

function isMainAdmin() {
  const value = currentUser?.is_main_admin;
  return value === true || value === 1 || value === "1";
}

function has(permission) {
  return isMainAdmin() || currentUser?.permissions?.[permission] === true;
}

async function api(path, opts = {}) {
  const r = await fetch(path, {
    ...opts,
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
      ...(opts.headers || {})
    }
  });

  const d = await r.json().catch(() => ({}));

  if (!r.ok) throw Error(d.error || "Request failed");

  return d;
}

function msg(el, t) {
  const node = $(el);
  if (node) node.textContent = t;
}

function esc(s = "") {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function dateFormat(value) {
  if (!value) return "—";
  const d = new Date(value);
  return isNaN(d) ? esc(value) : d.toLocaleString();
}

/* CLOUDINARY DIRECT GALLERY UPLOAD */

function uploadMessage(selector, message) {
  msg(selector, message);
}

// কিছু মোবাইল Gallery/File Picker ছবির MIME type ফাঁকা বা
// application/octet-stream দেয়। সে ক্ষেত্রে ফাইলের extension যাচাই করা হয়।
function isGalleryImageFile(file) {
  if (!file) return false;
  if (String(file.type || "").toLowerCase().startsWith("image/")) return true;

  const extension = String(file.name || "").split(".").pop().toLowerCase();
  return ["jpg", "jpeg", "png", "gif", "webp", "avif", "bmp", "heic", "heif", "tif", "tiff"].includes(extension);
}

async function uploadImageToCloudinary(endpoint, file, onProgress) {
  if (!file) throw Error("প্রথমে Gallery থেকে একটি ছবি নির্বাচন করুন।");

  if (!isGalleryImageFile(file)) {
    throw Error("শুধু Image File Upload করা যাবে।");
  }

  // Backend থেকে signed upload information নেওয়া হচ্ছে।
  // এই request-এ missing Cloudinary variable-এর নামও দেখানো হবে,
  // যাতে generic configuration error-এর আড়ালে আসল কারণ হারিয়ে না যায়।
  const signResponse = await fetch(endpoint, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({})
  });
  const signed = await signResponse.json().catch(() => ({}));

  if (!signResponse.ok) {
    const missing = Array.isArray(signed.missing)
      ? signed.missing.join(", ")
      : "";
    throw Error(
      missing
        ? (signed.error || "Cloudinary configuration is incomplete.") +
          " Missing: " + missing
        : (signed.error || "Cloudinary upload configuration request failed.")
    );
  }

  const uploadUrl = signed.upload_url ||
    (signed.cloud_name
      ? `https://api.cloudinary.com/v1_1/${encodeURIComponent(signed.cloud_name)}/image/upload`
      : "");

  const apiKey = signed.api_key || signed.apiKey;
  const timestamp = signed.timestamp;
  const folder = signed.folder;
  const signature = signed.signature;

  if (!uploadUrl || !apiKey || !timestamp || !signature) {
    const missing = Array.isArray(signed.missing)
      ? signed.missing.join(", ")
      : "";

    throw Error(
      signed.error ||
      (missing
        ? "Backend configuration missing: " + missing
        : "Cloudinary Upload Signature পাওয়া যায়নি।")
    );
  }

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", apiKey);
  form.append("timestamp", String(timestamp));

  if (folder) form.append("folder", folder);

  form.append("signature", signature);

  // XMLHttpRequest ব্যবহার করা হয়েছে যাতে Upload Progress দেখা যায়।
  const uploaded = await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open("POST", uploadUrl, true);
    xhr.responseType = "text";
    xhr.timeout = 600000;

    xhr.upload.addEventListener("progress", event => {
      if (event.lengthComputable && typeof onProgress === "function") {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress(percent);
      }
    });

    xhr.addEventListener("load", () => {
      let result = {};

      try {
        result = JSON.parse(xhr.responseText || "{}");
      } catch {
        reject(Error("Cloudinary থেকে সঠিক Response পাওয়া যায়নি।"));
        return;
      }

      if (
        xhr.status < 200 ||
        xhr.status >= 300 ||
        !result.secure_url ||
        !result.public_id
      ) {
        reject(Error(
          result.error?.message ||
          "ছবি Cloudinary-তে Upload করা যায়নি।"
        ));
        return;
      }

      resolve(result);
    });

    xhr.addEventListener("error", () => {
      reject(Error("Network Error: ছবি Upload করা যায়নি।"));
    });

    xhr.addEventListener("abort", () => {
      reject(Error("ছবি Upload বাতিল হয়েছে।"));
    });

    xhr.addEventListener("timeout", () => {
      reject(Error("Upload করতে বেশি সময় লাগছে। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।"));
    });

    xhr.send(form);
  });

  return uploaded;
}

/* REGISTRATION FORM */

function showRegistrationPanel() {
  $("#loginPanel")?.classList.add("hidden");
  $("#registrationPanel")?.classList.remove("hidden");
  msg("#registrationMsg", "");
}

function showLoginPanel() {
  $("#registrationPanel")?.classList.add("hidden");
  $("#loginPanel")?.classList.remove("hidden");
  msg("#loginMsg", "");
}

$("#showRegistrationBtn")?.addEventListener("click", showRegistrationPanel);
$("#showLoginBtn")?.addEventListener("click", showLoginPanel);

$("#registrationForm")?.addEventListener("submit", async e => {
  e.preventDefault();

  const fullName = $("#registerName")?.value.trim() || "";
  const fatherName = $("#registerFatherName")?.value.trim() || "";
  const address = $("#registerAddress")?.value.trim() || "";
  const email = $("#registerEmail")?.value.trim().toLowerCase() || "";
  const phone = $("#registerPhone")?.value.trim() || "";
  const password = $("#registerPassword")?.value || "";
  const confirmPassword = $("#registerConfirmPassword")?.value || "";

  if (!fullName || !fatherName || !address || !email || !phone || !password || !confirmPassword) {
    msg("#registrationMsg", "সবগুলো তথ্য পূরণ করুন।");
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    msg("#registrationMsg", "সঠিক Email Address লিখুন।");
    return;
  }

  if (password.length < 10) {
    msg("#registrationMsg", "Password কমপক্ষে ১০ অক্ষরের হতে হবে।");
    return;
  }

  if (password !== confirmPassword) {
    msg("#registrationMsg", "দুটি Password মিলছে না।");
    return;
  }

  const button = $("#registrationSubmitBtn");

  try {
    if (button) {
      button.disabled = true;
      button.textContent = "Submitting...";
    }

    await api("/api/register", {
      method: "POST",
      body: JSON.stringify({
        full_name: fullName,
        father_name: fatherName,
        address,
        email,
        phone,
        password,
        confirm_password: confirmPassword
      })
    });

    $("#registrationForm")?.reset();

    msg(
      "#registrationMsg",
      "আপনার Registration আবেদন সফলভাবে জমা হয়েছে। Main Admin আবেদন যাচাই করবেন। সাধারণত ২৪ ঘণ্টার মধ্যে সিদ্ধান্ত জানানো হবে। অনুমোদন পাওয়ার পর Login করতে পারবেন।"
    );
  } catch (e) {
    msg("#registrationMsg", "Registration Error: " + e.message);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Submit Registration";
    }
  }
});

/* MOBILE SIDEBAR */

function closeMobileMenu() {
  const sidebar = $("#adminSidebar");
  const backdrop = $("#sidebarBackdrop");
  const button = $("#mobileMenuBtn");

  sidebar?.classList.remove("open");
  backdrop?.classList.remove("show");
  button?.setAttribute("aria-expanded", "false");
  document.body.classList.remove("menu-open");
}

function toggleMobileMenu() {
  const sidebar = $("#adminSidebar");
  const backdrop = $("#sidebarBackdrop");
  const button = $("#mobileMenuBtn");

  if (!sidebar) return;

  const isOpen = !sidebar.classList.contains("open");

  sidebar.classList.toggle("open", isOpen);
  backdrop?.classList.toggle("show", isOpen);
  button?.setAttribute("aria-expanded", String(isOpen));
  document.body.classList.toggle("menu-open", isOpen);
}

$("#mobileMenuBtn")?.addEventListener("click", toggleMobileMenu);
$("#sidebarBackdrop")?.addEventListener("click", closeMobileMenu);

document.addEventListener("keydown", e => {
  if (e.key === "Escape") closeMobileMenu();
});

window.addEventListener("resize", () => {
  if (window.innerWidth > 700) closeMobileMenu();
});

/* WRITER PROFILE */

function createProfileUI() {
  const profilePage = $("#profilePage");
  const profileForm = $("#writerProfileForm");

  if (!profilePage || !profileForm) {
    console.error("Writer Profile HTML elements পাওয়া যায়নি।");
    return;
  }

  if (!$("#profilePermissionNote")) {
    const note = document.createElement("div");
    note.id = "profilePermissionNote";
    note.className = "notice";

    const panelHead = profilePage.querySelector(".panel-head");

    if (panelHead) {
      panelHead.insertAdjacentElement("afterend", note);
    } else {
      profileForm.prepend(note);
    }
  }

  if (!profileForm.dataset.profileBound) {
    profileForm.dataset.profileBound = "true";

    profileForm.addEventListener("submit", e => {
      e.preventDefault();
      saveWriterProfile();
    });
  }

  $("#profilePhotoUrl")?.addEventListener(
    "input",
    updateProfilePhotoPreview
  );

  $("#profileDisplayName")?.addEventListener("input", updateProfilePreview);
  $("#profileBio")?.addEventListener("input", updateProfilePreview);

  if (window.lucide) lucide.createIcons();
}

function updateProfilePhotoPreview() {
  const input = $("#profilePhotoUrl");
  const preview = $("#profilePhotoPreview");

  if (!preview) return;

  const url = input?.value.trim();

  preview.onerror = () => {
    preview.onerror = null;
    preview.src = "https://placehold.co/160x160?text=Writer";
  };

  preview.src = url || "https://placehold.co/160x160?text=Writer";
}

function updateProfilePreview() {
  const name = $("#profileDisplayName")?.value.trim();
  const bio = $("#profileBio")?.value.trim();

  const previewName = $("#profilePreviewName");
  const previewBio = $("#profilePreviewBio");

  if (previewName) {
    previewName.textContent = name || "Writer Name";
  }

  if (previewBio) {
    previewBio.textContent = bio || "আপনার Bio এখানে দেখা যাবে।";
  }
}

function applyProfilePermission() {
  const allowed = has("writer_profile_edit");
  const note = $("#profilePermissionNote");

  const fields = [
    "#profileDisplayName",
    "#profileBio",
    "#profilePhotoUrl",
    "#profileWebsiteUrl",
    "#profilePhotoFile",
    "#profilePhotoUploadBtn"
  ];

  fields.forEach(selector => {
    const field = $(selector);
    if (field) field.disabled = !allowed;
  });

  const saveButton = $("#profileSaveBtn");

  if (saveButton) {
    saveButton.disabled = !allowed;
    saveButton.classList.toggle("hidden", !allowed);
  }

  if (note) {
    note.textContent = allowed
      ? "আপনার Writer Profile সম্পাদনার অনুমতি সক্রিয় আছে।"
      : "Main Admin এখনো Profile সম্পাদনার অনুমতি দেননি। আপনি শুধু নিজের Profile দেখতে পারবেন।";

    note.classList.toggle("hidden", false);
  }
}

/* WRITER PROFILE PHOTO GALLERY UPLOAD */

async function uploadProfilePhoto() {
  if (!has("writer_profile_edit")) {
    uploadMessage("#profilePhotoUploadMsg", "Profile Photo পরিবর্তনের অনুমতি আপনার নেই।");
    return;
  }

  const fileInput = $("#profilePhotoFile");
  const button = $("#profilePhotoUploadBtn");
  const file = fileInput?.files?.[0];

  if (!file) {
    uploadMessage("#profilePhotoUploadMsg", "প্রথমে Gallery থেকে একটি ছবি নির্বাচন করুন।");
    return;
  }

  if (!isGalleryImageFile(file)) {
    uploadMessage("#profilePhotoUploadMsg", "শুধু Image File Upload করা যাবে।");
    return;
  }

  try {
    if (button) {
      button.disabled = true;
      button.textContent = "Uploading...";
    }

    uploadMessage("#profilePhotoUploadMsg", "Upload প্রস্তুত হচ্ছে...");

    const uploaded = await uploadImageToCloudinary(
      "/api/profile-photo/sign",
      file,
      percent => uploadMessage(
        "#profilePhotoUploadMsg",
        `Profile Photo Upload হচ্ছে... ${percent}%`
      )
    );

    const photoInput = $("#profilePhotoUrl");

    if (photoInput) {
      photoInput.value = uploaded.secure_url;
      photoInput.dispatchEvent(new Event("input", { bubbles: true }));
    }

    if (fileInput) fileInput.value = "";

    updateProfilePhotoPreview();

    uploadMessage(
      "#profilePhotoUploadMsg",
      "ছবি Upload হয়েছে। Profile Save Writer Profile বাটনে ক্লিক করে সংরক্ষণ করুন।"
    );
  } catch (e) {
    uploadMessage("#profilePhotoUploadMsg", "Upload Error: " + e.message);
  } finally {
    if (button) {
      button.disabled = !has("writer_profile_edit");
      button.textContent = "Upload Photo";
    }
  }
}

$("#profilePhotoUploadBtn")?.addEventListener("click", uploadProfilePhoto);

async function loadWriterProfile() {
  if (!currentUser) return;

  msg("#profileMsg", "Profile loading...");

  try {
    const d = await api("/api/profile");
    const profile = d.profile || d.user || d;

    writerProfile = profile || {};

    const displayName = $("#profileDisplayName");
    const bio = $("#profileBio");
    const photo = $("#profilePhotoUrl");
    const website = $("#profileWebsiteUrl");

    if (displayName) {
      displayName.value = profile.display_name || profile.name || "";
    }

    if (bio) bio.value = profile.bio || "";
    if (photo) photo.value = profile.photo_url || "";
    if (website) website.value = profile.website_url || "";

    updateProfilePhotoPreview();
    updateProfilePreview();
    applyProfilePermission();

    msg("#profileMsg", "");
  } catch (e) {
    msg("#profileMsg", "Profile Load Error: " + e.message);
  }
}

async function saveWriterProfile() {
  if (!has("writer_profile_edit")) {
    msg("#profileMsg", "Profile সম্পাদনার অনুমতি আপনার নেই।");
    return;
  }

  const displayName = $("#profileDisplayName")?.value.trim() || "";
  const bio = $("#profileBio")?.value.trim() || "";
  const photoUrl = $("#profilePhotoUrl")?.value.trim() || "";
  const websiteUrl = $("#profileWebsiteUrl")?.value.trim() || "";

  if (!displayName) {
    msg("#profileMsg", "Writer Name লিখুন।");
    return;
  }

  const button = $("#profileSaveBtn");

  try {
    if (button) {
      button.disabled = true;
      button.textContent = "Saving...";
    }

    await api("/api/profile", {
      method: "PUT",
      body: JSON.stringify({
        display_name: displayName,
        bio,
        photo_url: photoUrl,
        website_url: websiteUrl
      })
    });

    writerProfile = {
      ...writerProfile,
      display_name: displayName,
      bio,
      photo_url: photoUrl,
      website_url: websiteUrl
    };

    updateProfilePhotoPreview();
    updateProfilePreview();

    msg("#profileMsg", "আপনার Writer Profile সফলভাবে সংরক্ষণ হয়েছে।");
  } catch (e) {
    msg("#profileMsg", "Save Error: " + e.message);
  } finally {
    if (button) {
      button.disabled = !has("writer_profile_edit");
      button.textContent = "Save Writer Profile";
    }
  }
}

/* AUTH */

async function check() {
  try {
    const d = await api("/api/me");

    if (d.user) {
      currentUser = d.user;
      showApp();
    }
  } catch (e) {
    console.error("Session check failed:", e);
  }
}

function showApp() {
  if (!currentUser) return;

  $("#loginView")?.classList.add("hidden");
  $("#appView")?.classList.remove("hidden");

  const emailElement = $("#adminEmail");
  if (emailElement) emailElement.textContent = currentUser.email || "";

  createProfileUI();
  applyPermissions();

  const firstPage = has("dashboard_view")
    ? "dashboard"
    : has("article_write") || has("article_view_all")
      ? "posts"
      : has("comments_view")
        ? "comments"
        : has("reviews_view")
          ? "reviews"
          : has("users_manage")
            ? "users"
            : isMainAdmin()
              ? "hero"
              : "profile";

  go(firstPage);

  if (window.lucide) lucide.createIcons();
}


/* LIVE CHAT INBOX */
let activeChatConversation = "";
let chatRefreshTimer = null;
async function loadChatInbox() {
  if (!isMainAdmin()) return;
  const list = $("#chatConversationList");
  if (list && !list.dataset.loaded) list.innerHTML = '<p class="muted">Loading conversations...</p>';
  try {
    const data = await api("/api/chat/admin/conversations");
    const rows = data.conversations || [];
    if (!rows.length) {
      if (list) list.innerHTML = '<p class="muted chat-empty">এখনো কোনো Visitor মেসেজ করেননি।</p>';
    } else if (list) {
      list.innerHTML = rows.map(row => `
        <button type="button" class="chat-conversation ${row.id === activeChatConversation ? "active" : ""}" data-chat-id="${esc(row.id)}">
          <span class="chat-avatar">${esc((row.visitor_name || "V").slice(0,1).toUpperCase())}</span>
          <span class="chat-conversation-copy"><b>${esc(row.visitor_name || "Visitor")}</b><small>${esc(row.last_message || "New conversation")}</small><time>${dateFormat(row.last_message_at)}</time></span>
          ${Number(row.unread) > 0 ? '<i class="chat-unread">' + Number(row.unread) + '</i>' : ''}
        </button>`).join("");
      list.dataset.loaded = "1";
      list.querySelectorAll("[data-chat-id]").forEach(button => button.addEventListener("click", () => {
        activeChatConversation = button.dataset.chatId;
        loadChatThread();
        loadChatInbox();
      }));
    }
    if (activeChatConversation) await loadChatThread();
    if (!chatRefreshTimer) chatRefreshTimer = setInterval(() => {
      if (!document.hidden && !$("#chatPage")?.classList.contains("hidden")) loadChatInbox();
    }, 1500);
  } catch (error) {
    if (list) list.innerHTML = '<p class="msg">' + esc(error.message) + '</p>';
  }
}
async function loadChatThread() {
  if (!activeChatConversation) return;
  try {
    const data = await api("/api/chat/admin/messages?conversation_id=" + encodeURIComponent(activeChatConversation));
    const messages = data.messages || [];
    const thread = $("#chatThreadMessages");
    if (thread) {
      thread.innerHTML = messages.map(item => '<div class="chat-admin-bubble ' + (item.sender === "admin" ? "sent" : "received") + '"><p>' + esc(item.message).replace(/\n/g,"<br>") + '</p><time>' + dateFormat(item.created_at) + '</time></div>').join("") || '<p class="muted">কোনো মেসেজ নেই।</p>';
      thread.scrollTop = thread.scrollHeight;
    }
    const active = $("#chatConversationList [data-chat-id].active");
    const title = $("#chatThreadTitle");
    if (title && active) title.textContent = active.querySelector("b")?.textContent || "Visitor";
    const meta = $("#chatThreadMeta");
    if (meta) meta.textContent = "Visitor-এর সঙ্গে Live Chat";
  } catch (error) { msg("#chatAdminStatus", error.message); }
}
$("#chatRefreshBtn")?.addEventListener("click", () => { loadChatInbox(); });
$("#chatReplyForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const input = $("#chatReplyInput");
  const message = input?.value.trim();
  if (!activeChatConversation || !message) return;
  const button = event.currentTarget.querySelector("button");
  if (button) button.disabled = true;
  try {
    await api("/api/chat/admin/messages", { method: "POST", body: JSON.stringify({ conversation_id: activeChatConversation, message }) });
    input.value = "";
    msg("#chatAdminStatus", "Reply পাঠানো হয়েছে।");
    await loadChatThread();
    await loadChatInbox();
  } catch (error) { msg("#chatAdminStatus", error.message); }
  finally { if (button) button.disabled = false; }
});


/* KOTHA — WebRTC audio/video calls for Main Admin */
let adminCallPc=null,adminCallStream=null,adminCallTimer=null,adminCallLastSignal=0,adminCallConversation="";
const adminCallState=$("#adminChatCallState"),adminCallVideos=$("#adminChatVideos"),adminCallLocal=$("#adminChatLocal"),adminCallRemote=$("#adminChatRemote");
function adminCallSay(t){if(adminCallState)adminCallState.textContent=t;}
async function adminCallSignal(type,payload={}){if(!activeChatConversation)throw Error("প্রথমে Visitor chat নির্বাচন করুন।");await api("/api/chat/signals?side=admin",{method:"POST",body:JSON.stringify({conversation_id:activeChatConversation,type,payload,side:"admin"})});}
async function adminCallSetup(kind){if(!navigator.mediaDevices?.getUserMedia)throw Error("এই Browser-এ Camera/Microphone পাওয়া যাচ্ছে না।");adminCallStream=await navigator.mediaDevices.getUserMedia({audio:true,video:kind==="video"});adminCallLocal.srcObject=adminCallStream;adminCallVideos.hidden=kind!=="video";adminCallPc=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}]});adminCallStream.getTracks().forEach(t=>adminCallPc.addTrack(t,adminCallStream));adminCallPc.ontrack=e=>{adminCallRemote.srcObject=e.streams[0];adminCallVideos.hidden=false;};adminCallPc.onicecandidate=e=>{if(e.candidate)adminCallSignal("ice",{candidate:e.candidate.toJSON()}).catch(err=>adminCallSay(err.message));};adminCallPc.onconnectionstatechange=()=>{if(adminCallPc&&adminCallPc.connectionState==="connected")adminCallSay("Call connected");else if(adminCallPc&&["failed","disconnected"].includes(adminCallPc.connectionState))adminCallSay("Connection interrupted; TURN/network settings may be required.");};$("#adminChatHangup").disabled=false;$("#adminChatAudio").disabled=true;$("#adminChatVideo").disabled=true;}
async function adminStartCall(kind){try{if(!activeChatConversation)throw Error("প্রথমে Visitor conversation নির্বাচন করুন।");adminCallConversation=activeChatConversation;adminCallLastSignal=0;adminCallSay("Camera/Microphone permission চাইছে...");await adminCallSetup(kind);const offer=await adminCallPc.createOffer();await adminCallPc.setLocalDescription(offer);await adminCallSignal("offer",{sdp:offer.sdp,kind});adminCallSay("Visitor-এর কাছে call পাঠানো হয়েছে...");}catch(e){adminCallSay(e.message);await adminEndCall(false);}}
let adminQueuedIce=[];
async function adminReceiveSignal(item){const p=item.payload||{};if(item.type==="hangup"){await adminEndCall(false);adminCallSay("Visitor call ended");return;}if(item.type==="offer"&&!adminCallPc){try{adminCallConversation=activeChatConversation;adminCallSay("Incoming "+(p.kind==="video"?"video":"audio")+" call...");await adminCallSetup(p.kind==="video"?"video":"audio");await adminCallPc.setRemoteDescription({type:"offer",sdp:p.sdp});for(const candidate of adminQueuedIce)await adminCallPc.addIceCandidate(candidate);adminQueuedIce=[];const answer=await adminCallPc.createAnswer();await adminCallPc.setLocalDescription(answer);await adminCallSignal("answer",{sdp:answer.sdp});adminCallSay("Call connecting...");}catch(e){adminCallSay(e.message);await adminEndCall(false);}return;}if(item.type==="answer"&&adminCallPc){await adminCallPc.setRemoteDescription({type:"answer",sdp:p.sdp});for(const candidate of adminQueuedIce)await adminCallPc.addIceCandidate(candidate);adminQueuedIce=[];adminCallSay("Call connected");return;}if(item.type==="ice"&&p.candidate&&adminCallPc){try{if(adminCallPc.remoteDescription)await adminCallPc.addIceCandidate(p.candidate);else adminQueuedIce.push(p.candidate);}catch(e){console.warn("ICE candidate",e);}}}
async function adminPollSignals(){if(!activeChatConversation||document.hidden||!$("#chatPage")||$("#chatPage").classList.contains("hidden"))return;if(adminCallConversation!==activeChatConversation){adminCallConversation=activeChatConversation;adminCallLastSignal=0;}try{const d=await api("/api/chat/signals?side=admin&conversation_id="+encodeURIComponent(activeChatConversation)+"&after="+adminCallLastSignal);for(const item of d.signals||[]){adminCallLastSignal=Math.max(adminCallLastSignal,Number(item.id)||0);await adminReceiveSignal(item);}}catch(e){if(adminCallPc)adminCallSay(e.message);}}
async function adminEndCall(notify=true){if(notify&&activeChatConversation)await adminCallSignal("hangup",{}).catch(()=>{});if(adminCallPc){adminCallPc.onicecandidate=null;adminCallPc.close();adminCallPc=null;}if(adminCallStream){adminCallStream.getTracks().forEach(t=>t.stop());adminCallStream=null;}if(adminCallLocal)adminCallLocal.srcObject=null;if(adminCallRemote)adminCallRemote.srcObject=null;if(adminCallVideos)adminCallVideos.hidden=true;$("#adminChatHangup").disabled=true;$("#adminChatAudio").disabled=false;$("#adminChatVideo").disabled=false;}
$("#adminChatAudio")?.addEventListener("click",()=>adminStartCall("audio"));$("#adminChatVideo")?.addEventListener("click",()=>adminStartCall("video"));$("#adminChatHangup")?.addEventListener("click",()=>adminEndCall(true));
if(!adminCallTimer)adminCallTimer=setInterval(adminPollSignals,1200);

/* LOGIN */

$("#loginBtn")?.addEventListener("click", async () => {
  const button = $("#loginBtn");

  try {
    if (button) button.disabled = true;

    await api("/api/login", {
      method: "POST",
      body: JSON.stringify({
        email: $("#email")?.value.trim().toLowerCase(),
        password: $("#password")?.value
      })
    });

    const session = await api("/api/me");

    if (!session.user) {
      throw Error("Login session পাওয়া যায়নি। আবার Login করুন।");
    }

    currentUser = session.user;
    showApp();
  } catch (e) {
    msg("#loginMsg", e.message);
  } finally {
    if (button) button.disabled = false;
  }
});

$("#setupBtn")?.addEventListener("click", async () => {
  try {
    await api("/api/setup", {
      method: "POST",
      body: JSON.stringify({
        email: $("#email").value.trim().toLowerCase(),
        password: $("#password").value
      })
    });

    msg("#loginMsg", "Admin created. এখন Sign in করুন।");
  } catch (e) {
    msg("#loginMsg", e.message);
  }
});

$("#logoutBtn")?.addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
  } finally {
    location.reload();
  }
});

/* E-BOOK LIBRARY — MAIN ADMIN */
let ebooks = [];

async function loadEbooks() {
  if (!isMainAdmin()) return;
  const list = $("#ebooksAdminList");
  if (list) list.innerHTML = '<p class="muted">E-Books loading...</p>';
  try {
    const data = await api("/api/ebooks?all=1");
    ebooks = Array.isArray(data.ebooks) ? data.ebooks : [];
    renderEbooksAdmin();
  } catch (error) {
    if (list) list.innerHTML = '<p class="msg">' + esc(error.message) + '</p>';
  }
}

function renderEbooksAdmin() {
  const list = $("#ebooksAdminList");
  if (!list) return;
  if (!ebooks.length) {
    list.innerHTML = '<p class="muted">এখনো কোনো E-Book Upload করা হয়নি।</p>';
    return;
  }
  list.innerHTML = `
    <div style="display:grid;gap:12px">
      ${ebooks.map(book => `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:14px;border:1px solid #dcebe1;border-radius:10px">
          <div style="min-width:0;flex:1">
            <strong>${esc(book.title)}</strong>
            <div class="muted">${esc(book.file_name)} · ${esc(String(book.file_type).toUpperCase())} · ${esc(book.status)}</div>
            <small class="muted">${dateFormat(book.created_at)}</small>
          </div>
          <div class="actions">
            <a class="mini" href="${esc(book.file_url)}" target="_blank" rel="noopener">Open file</a>
            <button type="button" class="mini delete" onclick="deleteEbook('${esc(book.id)}')">Delete</button>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

async function uploadEbookFile(file) {
  const extension = String(file?.name || "").split(".").pop().toLowerCase();
  if (!file || !["pdf", "doc", "docx"].includes(extension)) {
    throw Error("শুধু PDF, DOC অথবা DOCX ফাইল Upload করা যাবে।");
  }
  if (file.size > 25 * 1024 * 1024) {
    throw Error("ফাইলের সাইজ সর্বোচ্চ ২৫ MB হতে পারবে।");
  }
  const signed = await api("/api/ebooks/sign", {
    method: "POST",
    body: JSON.stringify({})
  });
  if (!signed?.upload_url || !signed?.api_key || !signed?.timestamp || !signed?.signature) {
    throw Error(signed?.error || "Cloudinary E-Book Upload Signature পাওয়া যায়নি।");
  }
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("api_key", signed.api_key);
  form.append("timestamp", String(signed.timestamp));
  form.append("folder", signed.folder);
  form.append("signature", signed.signature);
  return await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", signed.upload_url, true);
    xhr.responseType = "text";
    xhr.timeout = 600000;
    xhr.upload.addEventListener("progress", event => {
      if (event.lengthComputable) {
        const percent = Math.round(event.loaded / event.total * 100);
        msg("#ebookMsg", "E-Book Cloudinary-তে Upload হচ্ছে... " + percent + "%");
      }
    });
    xhr.addEventListener("load", () => {
      let uploaded = {};
      try { uploaded = JSON.parse(xhr.responseText || "{}"); }
      catch { reject(Error("Cloudinary থেকে সঠিক Response পাওয়া যায়নি।")); return; }
      if (xhr.status < 200 || xhr.status >= 300 || !uploaded.secure_url || !uploaded.public_id) {
        reject(Error(uploaded.error?.message || "Cloudinary E-Book Upload ব্যর্থ হয়েছে (HTTP " + xhr.status + ")."));
        return;
      }
      resolve(uploaded);
    });
    xhr.addEventListener("error", () => reject(Error("Network Error: E-Book Upload করা যায়নি।")));
    xhr.addEventListener("timeout", () => reject(Error("Upload করতে বেশি সময় লাগছে। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।")));
    xhr.addEventListener("abort", () => reject(Error("E-Book Upload বাতিল হয়েছে।")));
    xhr.send(form);
  });
}

$("#ebookForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!isMainAdmin()) return msg("#ebookMsg", "শুধু Main Admin E-Book Upload করতে পারবেন।");
  const button = $("#ebookUploadBtn");
  const file = $("#ebookFile")?.files?.[0];
  if (button) button.disabled = true;
  msg("#ebookMsg", "ফাইল Upload হচ্ছে...");
  try {
    const uploaded = await uploadEbookFile(file);
    msg("#ebookMsg", "ফাইল Upload হয়েছে, তথ্য সংরক্ষণ হচ্ছে...");
    const extension = String(file.name).split(".").pop().toLowerCase();
    await api("/api/ebooks", {
      method: "POST",
      body: JSON.stringify({
        title: $("#ebookTitle").value.trim(),
        description: $("#ebookDescription").value.trim(),
        file_name: file.name,
        file_url: uploaded.secure_url,
        public_id: uploaded.public_id,
        file_type: extension,
        status: $("#ebookStatus").value
      })
    });
    $("#ebookForm").reset();
    msg("#ebookMsg", "E-Book সফলভাবে Upload ও সংরক্ষণ হয়েছে।");
    await loadEbooks();
  } catch (error) {
    msg("#ebookMsg", "Upload Error: " + error.message);
  } finally {
    if (button) button.disabled = false;
  }
});

window.deleteEbook = async id => {
  if (!isMainAdmin() || !confirm("এই E-Book মুছে ফেলবেন?")) return;
  try {
    await api("/api/ebooks/" + encodeURIComponent(id), { method: "DELETE" });
    msg("#ebookMsg", "E-Book মুছে ফেলা হয়েছে।");
    await loadEbooks();
  } catch (error) {
    msg("#ebookMsg", "Delete Error: " + error.message);
  }
};

$("#ebookRefreshBtn")?.addEventListener("click", loadEbooks);


/* PERMISSION-BASED MENU */

const pageTitles = {
  dashboard: "Dashboard",
  posts: "My Articles / All Posts",
  news: "News Portal Management",
  editor: "Article Editor",
  hero: "Hero Image Slider",
  ebooks: "E-Book Library",
  comments: "Comments",
  chat: "Live Chat",
  reviews: "Reviews & Ratings",
  users: "Users & Permissions",
  profile: "My Writer Profile",
  services: "Our Services",
  navigation: "Website Navigation Features",
  "registration-requests": "Registration Requests",
  "user-submissions": "User Content Submissions",
  footer: "Footer Management"
};

const pagePermissions = {
  dashboard: "dashboard_view",
  posts: "article_write",
  editor: "article_write",
  comments: "comments_view",
  reviews: "reviews_view",
  users: "users_manage",
  footer: "footer_manage"
};

function canAccessPage(page) {
  if (page === "profile") return true;

  if (page === "registration-requests" || page === "user-submissions") {
    return isMainAdmin();
  }

  if (page === "services") {
    return isMainAdmin();
  }

  if (page === "posts" || page === "news") {
    return has("article_write") || has("article_view_all");
  }

  if (page === "hero" || page === "ebooks") {
    return isMainAdmin();
  }

  const permission = pagePermissions[page];

  if (permission) return has(permission);

  return isMainAdmin();
}

function applyPermissions() {
  document.querySelectorAll(".nav[data-page]").forEach(item => {
    const page = item.dataset.page;
    item.classList.toggle("hidden", !canAccessPage(page));
  });

  document.querySelectorAll("[data-goto]").forEach(item => {
    const page = item.dataset.goto;
    item.classList.toggle("hidden", !canAccessPage(page));
  });

  const userForm = $("#userForm");

  if (userForm) {
    userForm.classList.toggle("hidden", !has("users_manage"));
  }

  const articleUploadAllowed = has("article_write");

  ["#articleImageFile", "#articleImageUploadBtn", "#articleVideoFile", "#articleVideoUploadBtn"].forEach(selector => {
    const field = $(selector);
    if (field) field.disabled = !articleUploadAllowed;
  });

  applyProfilePermission();
}

function go(page) {
  if (!canAccessPage(page)) {
    alert("এই Page ব্যবহারের অনুমতি আপনার নেই।");
    return;
  }

  document.querySelectorAll(".page").forEach(x => {
    x.classList.add("hidden");
  });

  const pageIdMap = {
    "registration-requests": "registrationRequestsPage"
  };

  const targetId = pageIdMap[page] || `${page}Page`;
  const target = document.getElementById(targetId);

  if (!target) {
    console.error("Page element পাওয়া যায়নি:", targetId);
    return;
  }

  target.classList.remove("hidden");

  document.querySelectorAll(".nav[data-page]").forEach(x => {
    x.classList.toggle("active", x.dataset.page === page);
  });

  const pageTitle = $("#pageTitle");
  if (pageTitle) pageTitle.textContent = pageTitles[page] || page;

  closeMobileMenu();

  if (page === "dashboard") loadDashboard();
  if (page === "posts") loadPosts();
  if (page === "news") loadNewsManagement();
  if (page === "comments") loadComments();
  if (page === "chat") loadChatInbox();
  if (page === "reviews") loadReviews();
  if (page === "users") loadUsers();
  if (page === "hero") loadHeroSlides();
  if (page === "ebooks") loadEbooks();
  if (page === "profile") loadWriterProfile();
  if (page === "services") loadServices();
  if (page === "navigation") loadNavigationFeatures();
  if (page === "registration-requests") loadRegistrationRequests();
  if (page === "user-submissions") loadUserSubmissions();
  if (page === "footer") loadFooterSettings();

  if (window.lucide) lucide.createIcons();
}

/* NAVIGATION */

const contentManagementGroup = $("#contentManagementGroup");
const contentManagementToggle = $("#contentManagementToggle");
if (contentManagementGroup && contentManagementToggle) {
  contentManagementToggle.addEventListener("click", () => {
    const collapsed = contentManagementGroup.classList.toggle("is-collapsed");
    contentManagementToggle.setAttribute("aria-expanded", String(!collapsed));
  });
}

document.querySelectorAll(".nav[data-page]").forEach(b => {
  b.onclick = () => go(b.dataset.page);
});

document.querySelectorAll("[data-goto]").forEach(b => {
  b.onclick = () => {
    if (b.dataset.goto === "editor") resetForm();
    go(b.dataset.goto);
  };
});

/* USER CONTENT SUBMISSIONS — MAIN ADMIN */
async function loadUserSubmissions(){
 const list=$("#userSubmissionsList");if(!isMainAdmin()){if(list)list.textContent="শুধু Main Admin দেখতে পারবেন।";return;}
 if(list)list.textContent="Loading...";
 try{const d=await api("/api/user-submissions");const rows=d.submissions||[];
 if(!rows.length){list.innerHTML='<p class="muted">কোনো submission নেই।</p>';return;}
 list.innerHTML=rows.map(x=>'<article style="padding:14px 0;border-bottom:1px solid #e2ebe5"><div><strong>'+esc(x.title)+'</strong> <span class="status '+(x.status==='pending'?'draft':'')+'">'+esc(x.status)+'</span></div><p>'+esc(x.display_name||x.email||"User")+' · '+esc(x.content_type)+' · '+esc(x.category)+'</p><p>'+esc(String(x.body||"").slice(0,500))+'</p>'+(x.image?'<p><a href="'+esc(x.image)+'" target="_blank" rel="noopener">Image</a></p>':"")+(x.video_url?'<p><a href="'+esc(x.video_url)+'" target="_blank" rel="noopener">Video</a></p>':"")+(x.status==='pending'?'<div class="actions"><button class="mini" data-submission-action="approve" data-submission-id="'+esc(x.id)+'">Approve & Publish</button><button class="mini delete" data-submission-action="reject" data-submission-id="'+esc(x.id)+'">Reject</button></div>':(x.admin_note?'<small>'+esc(x.admin_note)+'</small>':""))+'</article>').join("");
 }catch(e){if(list)list.textContent="Load error: "+e.message;}
}
$("#userSubmissionsList")?.addEventListener("click",async e=>{
 const b=e.target.closest("[data-submission-action]");if(!b)return;
 const action=b.dataset.submissionAction,id=b.dataset.submissionId;
 if(!confirm(action==="approve"?"এই কনটেন্ট প্রকাশ করবেন?":"এই submission Reject করবেন?"))return;
 b.disabled=true;try{const d=await api("/api/user-submissions/"+encodeURIComponent(id)+"/"+action,{method:"POST",body:JSON.stringify({})});msg("#userSubmissionsMsg",action==="approve"?"অনুমোদিত ও প্রকাশিত হয়েছে।":"Reject করা হয়েছে।");await loadUserSubmissions();}catch(err){msg("#userSubmissionsMsg",err.message);b.disabled=false;}
});
$("#userSubmissionsRefresh")?.addEventListener("click",loadUserSubmissions);

/* REGISTRATION REQUEST MANAGEMENT — MAIN ADMIN */

async function loadRegistrationRequests() {
  const list = $("#registrationRequestsList");

  if (!isMainAdmin()) {
    if (list) {
      list.innerHTML = '<p class="msg">শুধু Main Admin Registration Requests দেখতে পারবেন।</p>';
    }
    return;
  }

  if (list) {
    list.innerHTML = '<p class="muted">Registration requests loading...</p>';
  }

  msg("#registrationRequestsMsg", "");

  try {
    const d = await api("/api/registration-requests");

    if (!Array.isArray(d.requests)) {
      throw Error("API থেকে Registration Requests-এর সঠিক তথ্য পাওয়া যায়নি।");
    }

    registrationRequests = d.requests;
    renderRegistrationRequests();
  } catch (e) {
    console.error("Registration Requests Load Error:", e);

    if (list) {
      list.innerHTML = `<p class="msg">Load Error: ${esc(e.message)}</p>`;
    }

    msg("#registrationRequestsMsg", "Registration Requests Load Error: " + e.message);
  }
}

function renderRegistrationRequests() {
  const list = $("#registrationRequestsList");

  if (!list) {
    console.error("registrationRequestsList element পাওয়া যায়নি।");
    msg("#registrationRequestsMsg", "HTML-এর registrationRequestsList element পাওয়া যায়নি।");
    return;
  }

  if (!registrationRequests.length) {
    list.innerHTML = '<p class="muted">এখনো কোনো Registration Request জমা পড়েনি।</p>';
    return;
  }

  list.innerHTML = registrationRequests.map((request, index) => {
    const status = String(request.status || "pending").toLowerCase();
    const isPending = status === "pending";

    let savedPermissions = {};

    try {
      savedPermissions = typeof request.permissions === "string"
        ? JSON.parse(request.permissions || "{}")
        : (request.permissions || {});
    } catch {}

    return `
      <div class="panel registration-request-card" style="margin:16px 0;padding:18px">
        <div class="panel-head">
          <h3>${esc(request.full_name || "নাম পাওয়া যায়নি")}</h3>
          <span class="status ${isPending ? "draft" : ""}">
            ${esc(status.toUpperCase())}
          </span>
        </div>

        <div class="registration-details" style="display:grid;gap:8px;margin:14px 0">
          <p><strong>Father's Name:</strong> ${esc(request.father_name || "—")}</p>
          <p><strong>Email:</strong> ${esc(request.email || "—")}</p>
          <p><strong>Phone:</strong> ${esc(request.phone || "—")}</p>
          <p><strong>Address:</strong> ${esc(request.address || "—")}</p>
          <p><strong>Applied:</strong> ${dateFormat(request.created_at)}</p>
          ${request.response_due_at
            ? `<p><strong>Response due:</strong> ${dateFormat(request.response_due_at)}</p>`
            : ""}
          ${request.reviewed_at
            ? `<p><strong>Reviewed:</strong> ${dateFormat(request.reviewed_at)}</p>`
            : ""}
        </div>

        ${isPending ? `
          <div class="registration-permissions" style="border-top:1px solid #ddd;padding-top:14px;margin-top:14px">
            <h4>অনুমতি নির্বাচন করুন</h4>
            <p class="muted">এই User কোন কোন কাজ করতে পারবেন তা নির্বাচন করুন।</p>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin:12px 0">
              ${Object.entries(permissionLabels).map(([key, label]) => `
                <label style="display:flex;gap:8px;align-items:center">
                  <input
                    type="checkbox"
                    data-registration-permission="${index}"
                    data-key="${key}"
                    ${savedPermissions[key] === true ||
                      (!Object.keys(savedPermissions).length && defaultPermissions[key] === true)
                      ? "checked"
                      : ""}
                  >
                  <span>${esc(label)}</span>
                </label>
              `).join("")}
            </div>
          </div>

          <div class="form-actions" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
            <button
              type="button"
              class="btn"
              onclick="approveRegistration('${esc(request.id)}', ${index})"
            >
              Approve & Create Account
            </button>

            <button
              type="button"
              class="btn light"
              onclick="rejectRegistration('${esc(request.id)}')"
            >
              Reject Request
            </button>
          </div>
        ` : `
          <p class="muted">
            ${status === "approved"
              ? "এই আবেদন Approve করা হয়েছে। User এখন Login করতে পারবেন।"
              : "এই আবেদন Reject করা হয়েছে।"}
          </p>
        `}
      </div>
    `;
  }).join("");

  if (window.lucide) lucide.createIcons();
}

window.approveRegistration = async (id, index) => {
  if (!isMainAdmin()) {
    alert("শুধু Main Admin Registration Approve করতে পারবেন।");
    return;
  }

  const request = registrationRequests[index];

  if (!request || String(request.id) !== String(id)) {
    alert("Registration Request পাওয়া যায়নি। Refresh করে আবার চেষ্টা করুন।");
    return;
  }

  const permissions = {};

  document.querySelectorAll(
    `[data-registration-permission="${index}"]`
  ).forEach(input => {
    if (input.checked) {
      permissions[input.dataset.key] = true;
    }
  });

  if (!confirm(
    `${request.full_name} (${request.email})-এর Registration Approve করে Account তৈরি করবেন?`
  )) {
    return;
  }

  try {
    msg("#registrationRequestsMsg", "Account তৈরি হচ্ছে...");

    await api(
      "/api/registration-requests/" + encodeURIComponent(id) + "/approve",
      {
        method: "POST",
        body: JSON.stringify({ permissions })
      }
    );

    msg(
      "#registrationRequestsMsg",
      "Registration Approve হয়েছে এবং User Account তৈরি হয়েছে।"
    );

    await loadRegistrationRequests();
  } catch (e) {
    msg("#registrationRequestsMsg", "Approval Error: " + e.message);
  }
};

window.rejectRegistration = async id => {
  if (!isMainAdmin()) {
    alert("শুধু Main Admin Registration Reject করতে পারবেন।");
    return;
  }

  const request = registrationRequests.find(
    item => String(item.id) === String(id)
  );

  if (!request) {
    alert("Registration Request পাওয়া যায়নি। Refresh করে আবার চেষ্টা করুন।");
    return;
  }

  if (!confirm(
    `${request.full_name} (${request.email})-এর Registration Reject করবেন?`
  )) {
    return;
  }

  try {
    msg("#registrationRequestsMsg", "Request Reject হচ্ছে...");

    await api(
      "/api/registration-requests/" + encodeURIComponent(id) + "/reject",
      {
        method: "POST",
        body: JSON.stringify({})
      }
    );

    msg("#registrationRequestsMsg", "Registration Request Reject করা হয়েছে।");

    await loadRegistrationRequests();
  } catch (e) {
    msg("#registrationRequestsMsg", "Reject Error: " + e.message);
  }
};

$("#registrationRefreshBtn")?.addEventListener(
  "click",
  loadRegistrationRequests
);

/* DASHBOARD */

async function loadDashboard() {
  if (!has("dashboard_view")) return;

  try {
    const d = await api("/api/stats");

    $("#mViews").textContent = d.views ?? 0;
    $("#mVisitors").textContent = d.visitors ?? 0;
    $("#mPosts").textContent = d.posts ?? 0;
    $("#mPublished").textContent = d.published ?? 0;
    $("#mPendingComments").textContent = d.pending_comments ?? 0;
    $("#mReviews").textContent = d.reviews ?? 0;

    $("#recentList").innerHTML = table(d.recent || []);
  } catch (e) {
    console.error(e);
  }
}

/* POSTS */

async function loadPosts() {
  if (!has("article_write") && !has("article_view_all")) return;

  try {
    const d = await api("/api/posts?status=all");

    posts = d.posts || [];

    const target = $("#allPosts");
    if (target) target.innerHTML = table(posts);
  } catch (e) {
    console.error(e);
  }
}

function table(rows) {
  if (!rows?.length) {
    return '<p class="muted">এখনো কোনো পোস্ট নেই।</p>';
  }

  return `
    <table class="table">
      <thead>
        <tr>
          <th>Article</th>
          <th>Author</th>
          <th>Status</th>
          <th>Views</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(p => {
          const canEdit = has("article_edit_all") ||
            (has("article_write") &&
             (isMainAdmin() || p.author_id === currentUser?.id));

          return `
            <tr>
              <td>
                <b>${esc(p.title_bn)}</b><br>
                <small>${esc(p.slug)}</small>
              </td>
              <td>${esc(p.author_name || "—")}</td>
              <td>
                <span class="status ${p.status === "draft" ? "draft" : ""}">
                  ${esc(p.status)}
                </span>
              </td>
              <td>${p.views || 0}</td>
              <td>
                <div class="actions">
                  ${canEdit ? `
                    <button class="mini" onclick="editPost('${esc(p.id)}')">
                      Edit
                    </button>
                  ` : ""}
                  ${has("article_delete") ? `
                    <button class="mini delete" onclick="deletePost('${esc(p.id)}')">
                      Delete
                    </button>
                  ` : ""}
                </div>
              </td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>
  `;
}

function updateArticleImagePreview() {
  const input = $("#image");
  const preview = $("#articleImagePreview");

  if (!preview) return;

  const url = input?.value.trim();

  if (!url) {
    preview.removeAttribute("src");
    preview.classList.add("hidden");
    return;
  }

  preview.onerror = () => {
    preview.classList.add("hidden");
  };

  preview.onload = () => {
    preview.classList.remove("hidden");
  };

  preview.src = url;
}

$("#image")?.addEventListener("input", updateArticleImagePreview);

/* ARTICLE IMAGE GALLERY UPLOAD */

async function uploadArticleImage() {
  if (!has("article_write")) {
    uploadMessage("#articleImageUploadMsg", "Article Image Upload করার অনুমতি আপনার নেই।");
    return;
  }

  const fileInput = $("#articleImageFile");
  const button = $("#articleImageUploadBtn");
  const file = fileInput?.files?.[0];

  if (!file) {
    uploadMessage("#articleImageUploadMsg", "প্রথমে Gallery থেকে একটি ছবি নির্বাচন করুন।");
    return;
  }

  if (!file.type?.startsWith("image/")) {
    uploadMessage("#articleImageUploadMsg", "শুধু Image File Upload করা যাবে।");
    return;
  }

  try {
    if (button) {
      button.disabled = true;
      button.textContent = "Uploading...";
    }

    uploadMessage("#articleImageUploadMsg", "Upload প্রস্তুত হচ্ছে...");

    const uploaded = await uploadImageToCloudinary(
      "/api/article-image/sign",
      file,
      percent => uploadMessage(
        "#articleImageUploadMsg",
        `Article Image Upload হচ্ছে... ${percent}%`
      )
    );

    const imageInput = $("#image");

    if (imageInput) {
      imageInput.value = uploaded.secure_url;
      imageInput.dispatchEvent(new Event("input", { bubbles: true }));
    }

    if (fileInput) fileInput.value = "";

    updateArticleImagePreview();

    uploadMessage(
      "#articleImageUploadMsg",
      "ছবি Upload হয়েছে। Article Save করলে ছবিটি সংরক্ষিত হবে।"
    );
  } catch (e) {
    uploadMessage("#articleImageUploadMsg", "Upload Error: " + e.message);
  } finally {
    if (button) {
      button.disabled = !has("article_write");
      button.textContent = "Upload Image";
    }
  }
}

$("#articleImageUploadBtn")?.addEventListener("click", uploadArticleImage);

async function uploadArticleVideo() {
  if (!has("article_write")) {
    msg("#articleVideoUploadMsg", "ভিডিও Upload করার অনুমতি আপনার নেই।");
    return;
  }
  const file = $("#articleVideoFile")?.files?.[0];
  const button = $("#articleVideoUploadBtn");
  if (!file) {
    msg("#articleVideoUploadMsg", "প্রথমে Gallery থেকে একটি ভিডিও নির্বাচন করুন।");
    return;
  }
  const allowed = /^(video\/(mp4|webm|ogg|quicktime)|application\/octet-stream)$/i.test(file.type || "") ||
    /\.(mp4|webm|ogg|mov|m4v)$/i.test(file.name || "");
  if (!allowed) {
    msg("#articleVideoUploadMsg", "শুধু MP4, WebM, OGG বা MOV ভিডিও Upload করা যাবে।");
    return;
  }
  if (file.size > 100 * 1024 * 1024) {
    msg("#articleVideoUploadMsg", "ভিডিও সর্বোচ্চ ১০০ MB হতে পারবে।");
    return;
  }
  if (button) { button.disabled = true; button.textContent = "Uploading..."; }
  try {
    msg("#articleVideoUploadMsg", "Cloudinary Upload প্রস্তুত হচ্ছে...");
    const signedResponse = await fetch("/api/article-video/sign", {
      method: "POST", credentials: "same-origin",
      headers: { "content-type": "application/json" }, body: JSON.stringify({})
    });
    const signed = await signedResponse.json().catch(() => ({}));
    if (!signedResponse.ok) throw Error(signed.error || "Video upload signature পাওয়া যায়নি।");
    if (!signed?.upload_url || !signed?.api_key || !signed?.timestamp || !signed?.signature) {
      throw Error(signed?.error || "Cloudinary Video Upload Signature পাওয়া যায়নি।");
    }
    const form = new FormData();
    form.append("file", file, file.name);
    form.append("api_key", signed.api_key);
    form.append("timestamp", String(signed.timestamp));
    form.append("folder", signed.folder);
    form.append("signature", signed.signature);
    const uploaded = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", signed.upload_url, true);
      xhr.responseType = "text";
      xhr.timeout = 600000;
      xhr.upload.addEventListener("progress", event => {
        if (event.lengthComputable) {
          const percent = Math.round(event.loaded / event.total * 100);
          msg("#articleVideoUploadMsg", "ভিডিও Upload হচ্ছে... " + percent + "%");
        }
      });
      xhr.addEventListener("load", () => {
        let result = {};
        try { result = JSON.parse(xhr.responseText || "{}"); }
        catch { reject(Error("Cloudinary থেকে সঠিক Response পাওয়া যায়নি।")); return; }
        if (xhr.status < 200 || xhr.status >= 300 || !result.secure_url) {
          reject(Error(result.error?.message || "ভিডিও Upload ব্যর্থ হয়েছে (HTTP " + xhr.status + ")."));
          return;
        }
        resolve(result);
      });
      xhr.addEventListener("error", () => reject(Error("Network Error: ভিডিও Upload করা যায়নি।")));
      xhr.addEventListener("timeout", () => reject(Error("ভিডিও Upload করতে বেশি সময় লাগছে। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।")));
      xhr.addEventListener("abort", () => reject(Error("ভিডিও Upload বাতিল হয়েছে।")));
      xhr.send(form);
    });
    $("#videoUrl").value = uploaded.secure_url;
    msg("#articleVideoUploadMsg", "ভিডিও Upload সম্পন্ন হয়েছে। Article Save করলে যুক্ত হবে।");
  } catch (error) {
    msg("#articleVideoUploadMsg", error.message);
  } finally {
    if (button) { button.disabled = false; button.textContent = "Upload Article Video"; }
  }
}
$("#articleVideoUploadBtn")?.addEventListener("click", uploadArticleVideo);

function resetForm() {
  $("#postForm").reset();
  $("#postId").value = "";
  $("#category").value = "সাধারণ";
  if ($("#postType")) $("#postType").value = "article";
  if ($("#showInNews")) $("#showInNews").checked = false;
  $("#editorTitle").textContent = "Write a new article";
  msg("#editorMsg", "");
  msg("#articleImageUploadMsg", "");

  if ($("#articleImageFile")) $("#articleImageFile").value = "";
  if ($("#articleVideoFile")) $("#articleVideoFile").value = "";
  if ($("#videoUrl")) $("#videoUrl").value = "";
  msg("#articleVideoUploadMsg", "");

  updateArticleImagePreview();

  const uploadButton = $("#articleImageUploadBtn");
  if (uploadButton) uploadButton.disabled = !has("article_write");
}

window.editPost = id => {
  const p = posts.find(x => x.id === id);

  if (!p) return;

  const canEdit = has("article_edit_all") ||
    (has("article_write") &&
     (isMainAdmin() || p.author_id === currentUser?.id));

  if (!canEdit) {
    alert("এই Article সম্পাদনার অনুমতি আপনার নেই।");
    return;
  }

  go("editor");

  $("#postId").value = p.id;

  const fields = {
    titleBn: p.title_bn,
    titleEn: p.title_en,
    slug: p.slug,
    category: p.category,
    postType: p.post_type || (p.is_news ? "news" : "article"),
    showInNews: p.is_news === 1 || p.is_news === true || p.is_news === "1",
    authorName: p.author_name,
    image: p.image,
    excerptBn: p.excerpt_bn,
    excerptEn: p.excerpt_en,
    bodyBn: String(p.body_bn || "").replace(/\n?\[\[READON_VIDEO:https?:\/\/[^\]]+\]\]/g, ""),
    bodyEn: String(p.body_en || "").replace(/\n?\[\[READON_VIDEO:https?:\/\/[^\]]+\]\]/g, ""),
    tags: p.tags,
    videoUrl: (String(p.body_bn || "").match(/\[\[READON_VIDEO:(https?:\/\/[^\]]+)\]\]/) || [,""])[1]
  };

  for (const [k, v] of Object.entries(fields)) {
    const field = $("#" + k);
    if (field) {
      if (field.type === "checkbox") field.checked = Boolean(v);
      else field.value = v || "";
    }
  }

  if ($("#articleImageFile")) $("#articleImageFile").value = "";
  if ($("#articleVideoFile")) $("#articleVideoFile").value = "";

  updateArticleImagePreview();
  msg("#articleImageUploadMsg", "");
  msg("#articleVideoUploadMsg", "");

  $("#editorTitle").textContent = "Edit article";
};

window.deletePost = async id => {
  if (!has("article_delete")) {
    alert("Article Delete করার অনুমতি আপনার নেই।");
    return;
  }

  if (!confirm("এই পোস্টটি স্থায়ীভাবে Delete করবেন?")) return;

  try {
    await api("/api/posts/" + encodeURIComponent(id), {
      method: "DELETE"
    });

    await loadPosts();

    if (has("dashboard_view")) loadDashboard();
  } catch (e) {
    alert(e.message);
  }
};

/* ARTICLE SAVE */

function formData(status) {
  return {
    title_bn: $("#titleBn").value,
    title_en: $("#titleEn").value,
    slug: $("#slug").value,
    title: $("#titleBn").value,
    category: $("#category").value,
    post_type: $("#postType")?.value || "article",
    is_news: $("#postType")?.value === "news" ? 1 : 0,
    author_name: $("#authorName").value,
    image: $("#image").value,
    excerpt_bn: $("#excerptBn").value,
    excerpt_en: $("#excerptEn").value,
    body_bn: $("#bodyBn").value.replace(/\n?\[\[READON_VIDEO:https?:\/\/[^\]]+\]\]/g, "") +
      ($("#videoUrl").value.trim() ? "\n\n[[READON_VIDEO:" + $("#videoUrl").value.trim() + "]]" : ""),
    body_en: $("#bodyEn").value.replace(/\n?\[\[READON_VIDEO:https?:\/\/[^\]]+\]\]/g, "") +
      ($("#videoUrl").value.trim() ? "\n\n[[READON_VIDEO:" + $("#videoUrl").value.trim() + "]]" : ""),
    tags: $("#tags").value,
    status
  };
}

async function savePost(status) {
  if (!has("article_write")) {
    msg("#editorMsg", "Article লেখার অনুমতি আপনার নেই।");
    return;
  }

  const canPublish = has("article_publish");
  const requestedStatus = status === "published" && !canPublish
    ? "draft"
    : status;

  const p = formData(requestedStatus);

  try {
    const id = $("#postId").value;

    if (id) {
      await api("/api/posts/" + encodeURIComponent(id), {
        method: "PUT",
        body: JSON.stringify(p)
      });
    } else {
      await api("/api/posts", {
        method: "POST",
        body: JSON.stringify(p)
      });
    }

    msg(
      "#editorMsg",
      requestedStatus === "published"
        ? "পোস্ট প্রকাশিত হয়েছে।"
        : "Draft সংরক্ষিত হয়েছে। Publish করার অনুমতি আপনার নেই।"
    );

    const savedType = p.post_type || "article";
    resetForm();
    await loadPosts();

    if (has("dashboard_view")) loadDashboard();

    go(savedType === "news" ? "news" : "posts");
  } catch (e) {
    msg("#editorMsg", e.message);
  }
}

async function loadNewsManagement() {
  const list = $("#newsPostsList");
  if (!list) return;
  list.innerHTML = '<p class="muted">News loading...</p>';
  try {
    const d = await api("/api/posts?status=all");
    posts = d.posts || [];
    const news = posts.filter(p => p.post_type === "news" || p.is_news === 1 || p.is_news === true);
    list.innerHTML = table(news);
  } catch (error) {
    list.innerHTML = '<p class="msg">' + esc(error.message) + '</p>';
  }
  await loadNewsCategories();
}
async function loadNewsCategories() {
  const list = $("#newsCategoryList");
  if (!list) return;
  try {
    const d = await api("/api/content-categories");
    const categories = (d.categories || []).filter(x => x.content_type === "news");
    list.innerHTML = categories.length
      ? '<div class="category-list">' + categories.map(x => '<span class="status">' + esc(x.name) + '</span>').join(" ") + '</div>'
      : '<p class="muted">এখনো News Category যোগ করা হয়নি।</p>';
  } catch (error) {
    list.innerHTML = '<p class="msg">' + esc(error.message) + '</p>';
  }
}
$("#newsCategoryForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const name = $("#newsCategoryName").value.trim();
  if (!name) return;
  try {
    await api("/api/content-categories", { method:"POST", body:JSON.stringify({content_type:"news",name}) });
    $("#newsCategoryName").value = "";
    msg("#newsCategoryMsg", "News Category যোগ হয়েছে।");
    await loadNewsCategories();
    await loadEditorCategoryOptions();
  } catch (error) {
    msg("#newsCategoryMsg", error.message);
  }
});
$("#newsCreateBtn")?.addEventListener("click", () => {
  resetForm();
  if ($("#postType")) $("#postType").value = "news";
  go("editor");
});
async function loadEditorCategoryOptions() {
  const list = $("#contentCategoryOptions");
  if (!list) return;
  try {
    const d = await api("/api/content-categories");
    const type = $("#postType")?.value || "article";
    list.innerHTML = (d.categories || []).filter(x => x.content_type === type)
      .map(x => '<option value="' + esc(x.name) + '"></option>').join("");
  } catch (_) {}
}
$("#postType")?.addEventListener("change", () => {
  if ($("#postType").value === "news" && $("#showInNews")) $("#showInNews").checked = true;
  loadEditorCategoryOptions();
});
loadEditorCategoryOptions();

$("#postForm").onsubmit = e => {
  e.preventDefault();
  savePost("published");
};

$("#draftBtn").onclick = () => savePost("draft");

/* HERO IMAGE SLIDER */

function heroMessage(message) {
  msg("#heroUploadMsg", message);
}

async function loadHeroSlides() {
  if (!isMainAdmin()) return;

  const list = $("#heroSlidesList");

  if (list) {
    list.innerHTML = '<p class="muted">Slider images loading...</p>';
  }

  try {
    const d = await api("/api/hero-slides");
    heroSlides = d.slides || [];
    renderHeroSlides();
  } catch (e) {
    if (list) {
      list.innerHTML = `<p class="msg">${esc(e.message)}</p>`;
    }
  }
}

function renderHeroSlides() {
  const list = $("#heroSlidesList");
  if (!list) return;

  if (!heroSlides.length) {
    list.innerHTML = '<p class="muted">এখনো কোনো Slider Image Upload করা হয়নি।</p>';
    return;
  }

  list.innerHTML = `
    <div class="hero-slides-grid">
      ${heroSlides.map(slide => `
        <div class="hero-slide-card">
          <img
            src="${esc(slide.image_url)}"
            alt="${esc(slide.alt_text || "Hero slide")}"
            loading="lazy"
          >

          <div class="hero-slide-info">
            <strong>${esc(slide.alt_text || "Hero Image")}</strong>

            <span class="status ${Number(slide.active) === 1 ? "" : "draft"}">
              ${Number(slide.active) === 1 ? "Active" : "Inactive"}
            </span>

            <small>${dateFormat(slide.created_at)}</small>

            <button
              type="button"
              class="mini delete"
              onclick="deleteHeroSlide('${esc(slide.id)}')"
            >
              Delete Image
            </button>
          </div>
        </div>
      `).join("")}
    </div>
  `;

  if (window.lucide) lucide.createIcons();
}

async function uploadHeroImage() {
  if (!isMainAdmin()) {
    heroMessage("শুধু Main Admin Hero Image Upload করতে পারবেন।");
    return;
  }

  const fileInput = $("#heroImageFile");
  const altInput = $("#heroAltText");
  const uploadButton = $("#heroUploadBtn");
  const file = fileInput?.files?.[0];

  if (!file) {
    heroMessage("প্রথমে আপনার Gallery থেকে একটি ছবি নির্বাচন করুন।");
    return;
  }

  if (!isGalleryImageFile(file)) {
    heroMessage("শুধু Image File Upload করা যাবে।");
    return;
  }

  if (uploadButton) uploadButton.disabled = true;

  try {
    heroMessage("Upload প্রস্তুত হচ্ছে...");

    const uploaded = await uploadImageToCloudinary(
      "/api/hero-slides/sign",
      file,
      percent => heroMessage(`ছবি Cloudinary-তে Upload হচ্ছে... ${percent}%`)
    );

    heroMessage("ছবি Upload হয়েছে। এখন সংরক্ষণ হচ্ছে...");

    await api("/api/hero-slides", {
      method: "POST",
      body: JSON.stringify({
        image_url: uploaded.secure_url,
        object_key: uploaded.public_id,
        alt_text: altInput?.value.trim() || ""
      })
    });

    if (fileInput) fileInput.value = "";
    if (altInput) altInput.value = "";

    heroMessage("ছবি সফলভাবে Upload ও সংরক্ষণ হয়েছে।");
    await loadHeroSlides();
  } catch (e) {
    heroMessage("Upload Error: " + e.message);
  } finally {
    if (uploadButton) uploadButton.disabled = false;
  }
}

window.deleteHeroSlide = async id => {
  if (!isMainAdmin()) {
    alert("শুধু Main Admin Hero Image Delete করতে পারবেন।");
    return;
  }

  const slide = heroSlides.find(item => String(item.id) === String(id));

  if (!slide) {
    alert("ছবিটি পাওয়া যায়নি।");
    return;
  }

  if (!confirm("এই Slider Image স্থায়ীভাবে Delete করবেন?")) return;

  try {
    heroMessage("ছবি Delete করার প্রস্তুতি চলছে...");

    const signed = await api(
      "/api/hero-slides/" + encodeURIComponent(id) + "/delete-sign",
      {
        method: "POST",
        body: JSON.stringify({})
      }
    );

    const cloudName = signed.cloud_name || signed.cloudName;
    const apiKey = signed.api_key || signed.apiKey;
    const timestamp = signed.timestamp;
    const signature = signed.signature;
    const publicId = signed.public_id || signed.object_key || slide.object_key;

    if (!cloudName || !apiKey || !timestamp || !signature || !publicId) {
      throw Error("Delete signature response অসম্পূর্ণ।");
    }

    const destroyUrl = signed.destroy_url ||
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`;

    const form = new FormData();

    form.append("public_id", publicId);
    form.append("api_key", apiKey);
    form.append("timestamp", String(timestamp));
    form.append("signature", signature);

    const destroyResponse = await fetch(destroyUrl, {
      method: "POST",
      body: form
    });

    const destroyed = await destroyResponse.json().catch(() => ({}));

    if (!destroyResponse.ok || destroyed.result !== "ok") {
      throw Error(destroyed.error?.message || "Cloudinary থেকে ছবি Delete করা যায়নি।");
    }

    await api("/api/hero-slides/" + encodeURIComponent(id), {
      method: "DELETE"
    });

    heroMessage("ছবি সফলভাবে Delete হয়েছে।");

    await loadHeroSlides();
  } catch (e) {
    heroMessage("Delete Error: " + e.message);
  }
};

$("#heroUploadBtn")?.addEventListener("click", uploadHeroImage);
$("#heroRefreshBtn")?.addEventListener("click", loadHeroSlides);

/* OUR SERVICES — MAIN ADMIN ONLY */

function serviceMessage(message) {
  msg("#serviceMsg", message);
}

function resetServiceForm() {
  const form = $("#serviceForm");
  if (!form) return;

  form.reset();

  if ($("#serviceId")) $("#serviceId").value = "";
  if ($("#serviceStatus")) $("#serviceStatus").value = "published";
  if ($("#serviceSortOrder")) $("#serviceSortOrder").value = "0";

  if ($("#serviceSaveBtn")) {
    $("#serviceSaveBtn").textContent = "Save Service";
  }

  serviceMessage("");
}

async function loadServices() {
  if (!isMainAdmin()) return;

  const list = $("#servicesList");

  if (list) {
    list.innerHTML = '<p class="muted">Services loading...</p>';
  }

  try {
    const d = await api("/api/services?all=1");
    services = d.services || [];
    renderServices();
  } catch (e) {
    if (list) {
      list.innerHTML = `<p class="msg">${esc(e.message)}</p>`;
    }
  }
}

function renderServices() {
  const list = $("#servicesList");
  if (!list) return;

  if (!services.length) {
    list.innerHTML = '<p class="muted">এখনো কোনো Service তৈরি করা হয়নি।</p>';
    return;
  }

  list.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Service</th>
            <th>Slug</th>
            <th>Status</th>
            <th>Order</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${services.map(service => `
            <tr>
              <td>
                <b>${esc(service.title)}</b>
                <br>
                <small>${esc(service.short_description || "")}</small>
              </td>
              <td>${esc(service.slug)}</td>
              <td>
                <span class="status ${service.status === "draft" ? "draft" : ""}">
                  ${esc(service.status || "draft")}
                </span>
              </td>
              <td>${Number(service.sort_order) || 0}</td>
              <td>
                <div class="actions">
                  <button
                    type="button"
                    class="mini"
                    onclick="editService('${esc(service.id)}')"
                  >
                    Edit
                  </button>

                  <button
                    type="button"
                    class="mini delete"
                    onclick="deleteService('${esc(service.id)}')"
                  >
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;

  if (window.lucide) lucide.createIcons();
}

window.editService = id => {
  if (!isMainAdmin()) {
    alert("শুধু Main Admin Service সম্পাদনা করতে পারবেন।");
    return;
  }

  const service = services.find(item => String(item.id) === String(id));

  if (!service) {
    alert("Service পাওয়া যায়নি।");
    return;
  }

  const values = {
    serviceId: service.id,
    serviceTitle: service.title,
    serviceSlug: service.slug,
    serviceShortDescription: service.short_description,
    serviceDescription: service.description,
    serviceImage: service.image_url,
    serviceButtonText: service.button_text,
    serviceButtonUrl: service.button_url,
    serviceStatus: service.status || "draft",
    serviceSortOrder: service.sort_order ?? 0
  };

  Object.entries(values).forEach(([id, value]) => {
    const field = $("#" + id);
    if (field) field.value = value ?? "";
  });

  if ($("#serviceSaveBtn")) {
    $("#serviceSaveBtn").textContent = "Update Service";
  }

  serviceMessage("আপনি এখন এই Service সম্পাদনা করছেন।");

  $("#serviceForm")?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
};

window.deleteService = async id => {
  if (!isMainAdmin()) {
    alert("শুধু Main Admin Service Delete করতে পারবেন।");
    return;
  }

  const service = services.find(item => String(item.id) === String(id));

  if (!service) {
    alert("Service পাওয়া যায়নি।");
    return;
  }

  if (!confirm(`"${service.title}" Service স্থায়ীভাবে Delete করবেন?`)) {
    return;
  }

  try {
    serviceMessage("Service Delete হচ্ছে...");

    await api("/api/services/" + encodeURIComponent(id), {
      method: "DELETE"
    });

    serviceMessage("Service সফলভাবে Delete হয়েছে।");

    resetServiceForm();
    await loadServices();
  } catch (e) {
    serviceMessage("Delete Error: " + e.message);
  }
};

async function saveService(e) {
  e?.preventDefault();

  if (!isMainAdmin()) {
    serviceMessage("শুধু Main Admin Service তৈরি বা সম্পাদনা করতে পারবেন।");
    return;
  }

  const title = $("#serviceTitle")?.value.trim() || "";
  const slug = $("#serviceSlug")?.value.trim() || "";
  const shortDescription = $("#serviceShortDescription")?.value.trim() || "";
  const description = $("#serviceDescription")?.value.trim() || "";
  const imageUrl = $("#serviceImage")?.value.trim() || "";
  const buttonText = $("#serviceButtonText")?.value.trim() || "";
  const buttonUrl = $("#serviceButtonUrl")?.value.trim() || "";
  const status = $("#serviceStatus")?.value || "draft";
  const sortOrder = Number($("#serviceSortOrder")?.value || 0);

  if (!title) {
    serviceMessage("Service Title লিখুন।");
    $("#serviceTitle")?.focus();
    return;
  }

  if (!slug) {
    serviceMessage("Service Slug লিখুন।");
    $("#serviceSlug")?.focus();
    return;
  }

  if (!description) {
    serviceMessage("Service-এর বিস্তারিত Description লিখুন।");
    $("#serviceDescription")?.focus();
    return;
  }

  const payload = {
    title,
    slug,
    short_description: shortDescription,
    description,
    image_url: imageUrl,
    button_text: buttonText,
    button_url: buttonUrl,
    status,
    sort_order: Number.isFinite(sortOrder) ? sortOrder : 0
  };

  const id = $("#serviceId")?.value.trim();
  const button = $("#serviceSaveBtn");

  try {
    if (button) {
      button.disabled = true;
      button.textContent = id ? "Updating..." : "Saving...";
    }

    if (id) {
      await api("/api/services/" + encodeURIComponent(id), {
        method: "PUT",
        body: JSON.stringify(payload)
      });
    } else {
      await api("/api/services", {
        method: "POST",
        body: JSON.stringify(payload)
      });
    }

    serviceMessage(
      status === "published"
        ? "Service সফলভাবে Publish হয়েছে।"
        : "Service Draft হিসেবে সংরক্ষণ হয়েছে।"
    );

    resetServiceForm();
    await loadServices();
  } catch (e) {
    serviceMessage("Save Error: " + e.message);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = $("#serviceId")?.value
        ? "Update Service"
        : "Save Service";
    }
  }
}

$("#serviceForm")?.addEventListener("submit", saveService);
$("#serviceResetBtn")?.addEventListener("click", resetServiceForm);
$("#serviceRefreshBtn")?.addEventListener("click", loadServices);

/* COMMENTS */

async function loadComments() {
  if (!has("comments_view")) return;

  try {
    const d = await api("/api/comments?status=all");
    const comments = d.comments || [];

    if (!comments.length) {
      $("#commentsList").innerHTML =
        '<p class="muted">এখনো কোনো মন্তব্য নেই।</p>';
      return;
    }

    $("#commentsList").innerHTML = `
      <table class="table">
        <thead>
          <tr>
            <th>Article</th>
            <th>Reader</th>
            <th>Comment</th>
            <th>Status</th>
            <th>Date</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${comments.map(c => `
            <tr>
              <td>
                <b>${esc(c.title_bn)}</b><br>
                <small>${esc(c.slug)}</small>
              </td>
              <td>${esc(c.name)}</td>
              <td>${esc(c.comment)}</td>
              <td>
                <span class="status ${c.status === "approved" ? "" : "draft"}">
                  ${esc(c.status)}
                </span>
              </td>
              <td>${dateFormat(c.created_at)}</td>
              <td>
                <div class="actions">
                  ${has("comments_moderate") && c.status !== "approved" ? `
                    <button class="mini" onclick="approveComment('${esc(c.id)}')">
                      Approve
                    </button>
                  ` : ""}
                  ${has("comments_moderate") && c.status !== "rejected" ? `
                    <button class="mini" onclick="rejectComment('${esc(c.id)}')">
                      Reject
                    </button>
                  ` : ""}
                  ${has("comments_delete") ? `
                    <button class="mini delete" onclick="deleteComment('${esc(c.id)}')">
                      Delete
                    </button>
                  ` : ""}
                  ${!has("comments_moderate") && !has("comments_delete")
                    ? '<span class="muted">শুধু দেখার অনুমতি</span>'
                    : ""}
                </div>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
  } catch (e) {
    $("#commentsList").innerHTML =
      `<p class="msg">${esc(e.message)}</p>`;
  }
}

window.approveComment = async id => {
  if (!has("comments_moderate")) return alert("অনুমতি নেই।");

  try {
    await api("/api/comments/" + encodeURIComponent(id) + "/approve", {
      method: "POST"
    });

    await loadComments();

    if (has("dashboard_view")) loadDashboard();
  } catch (e) {
    alert(e.message);
  }
};

window.rejectComment = async id => {
  if (!has("comments_moderate")) return alert("অনুমতি নেই।");

  try {
    await api("/api/comments/" + encodeURIComponent(id) + "/reject", {
      method: "POST"
    });

    await loadComments();

    if (has("dashboard_view")) loadDashboard();
  } catch (e) {
    alert(e.message);
  }
};

window.deleteComment = async id => {
  if (!has("comments_delete")) return alert("অনুমতি নেই।");

  if (!confirm("এই মন্তব্যটি Delete করবেন?")) return;

  try {
    await api("/api/comments/" + encodeURIComponent(id), {
      method: "DELETE"
    });

    await loadComments();

    if (has("dashboard_view")) loadDashboard();
  } catch (e) {
    alert(e.message);
  }
};

/* REVIEWS */

async function loadReviews() {
  if (!has("reviews_view")) return;

  try {
    const d = await api("/api/reviews");
    const reviews = d.reviews || [];

    if (!reviews.length) {
      $("#reviewsList").innerHTML =
        '<p class="muted">এখনো কোনো Review নেই।</p>';
      return;
    }

    $("#reviewsList").innerHTML = `
      <table class="table">
        <thead>
          <tr>
            <th>Article</th>
            <th>Reader</th>
            <th>Rating</th>
            <th>Review</th>
            <th>Date</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${reviews.map(r => `
            <tr>
              <td>
                <b>${esc(r.title_bn)}</b><br>
                <small>${esc(r.slug)}</small>
              </td>
              <td>${esc(r.name)}</td>
              <td>
                <span style="color:#e6a700">
                  ${"★".repeat(Math.max(0, Math.min(5, Number(r.rating) || 0)))}
                </span>
                ${esc(r.rating)}/5
              </td>
              <td>${esc(r.review || "—")}</td>
              <td>${dateFormat(r.created_at)}</td>
              <td>
                ${has("reviews_delete") ? `
                  <button class="mini delete" onclick="deleteReview('${esc(r.id)}')">
                    Delete
                  </button>
                ` : '<span class="muted">শুধু দেখার অনুমতি</span>'}
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
  } catch (e) {
    $("#reviewsList").innerHTML =
      `<p class="msg">${esc(e.message)}</p>`;
  }
}

window.deleteReview = async id => {
  if (!has("reviews_delete")) return alert("অনুমতি নেই।");

  if (!confirm("এই Review টি স্থায়ীভাবে Delete করবেন?")) return;

  try {
    await api("/api/reviews/" + encodeURIComponent(id), {
      method: "DELETE"
    });

    await loadReviews();

    if (has("dashboard_view")) loadDashboard();
  } catch (e) {
    alert(e.message);
  }
};

/* USERS & PERMISSIONS + WRITER PROFILE MANAGEMENT */

async function loadUsers() {
  if (!has("users_manage")) return;

  const list = $("#usersList");

  if (list) {
    list.innerHTML = '<p class="muted">Users loading...</p>';
  }

  try {
    const d = await api("/api/users");
    users = d.users || [];

    const canGrant = isMainAdmin();

    if (!list) return;

    list.innerHTML = `
      <table class="table">
        <thead>
          <tr>
            <th>Email</th>
            <th>Role</th>
            <th>Created</th>
            ${canGrant ? "<th>Permissions & Writer Profile</th>" : ""}
          </tr>
        </thead>
        <tbody>
          ${users.map((u, index) => {
            let perms = {};

            try {
              perms = typeof u.permissions === "string"
                ? JSON.parse(u.permissions || "{}")
                : (u.permissions || {});
            } catch {}

            const isMain = u.is_main_admin === true ||
              u.is_main_admin === 1 ||
              u.is_main_admin === "1" ||
              u.email?.toLowerCase() === currentUser.email?.toLowerCase();

            return `
              <tr>
                <td>${esc(u.email)}</td>
                <td>${esc(u.role)}</td>
                <td>${dateFormat(u.created_at)}</td>

                ${canGrant ? `
                  <td>
                    ${isMain ? `
                      <span class="status">Main Admin</span>
                    ` : `
                      <details style="margin-bottom:10px">
                        <summary class="mini">Manage Permissions</summary>

                        <div style="min-width:240px;padding:12px">
                          ${Object.entries(permissionLabels).map(([key, label]) => `
                            <label style="display:flex;gap:8px;align-items:center;margin:8px 0">
                              <input
                                type="checkbox"
                                data-user-permission="${index}"
                                data-key="${key}"
                                ${perms[key] === true ? "checked" : ""}
                              >
                              <span>${esc(label)}</span>
                            </label>
                          `).join("")}

                          <button
                            type="button"
                            class="mini"
                            onclick="saveUserPermissions(${index})"
                          >
                            Save Permissions
                          </button>

                          <p class="muted" style="font-size:12px">
                            নতুন User-এর প্রাথমিক অনুমতি: Article Write, Comments Read, Reviews Read।
                          </p>
                        </div>
                      </details>

                      <details>
                        <summary class="mini">Edit Writer Profile</summary>

                        <div style="min-width:260px;max-width:420px;padding:12px">
                          <div style="margin-bottom:12px">
                            <label
                              for="writer-display-${index}"
                              style="display:block;font-weight:600;margin-bottom:5px"
                            >
                              Display Name
                            </label>

                            <input
                              type="text"
                              id="writer-display-${index}"
                              value="${esc(u.display_name || "")}"
                              maxlength="100"
                              placeholder="Writer Name"
                              style="width:100%;box-sizing:border-box;padding:9px;border:1px solid #ccc;border-radius:6px"
                            >
                          </div>

                          <div style="margin-bottom:12px">
                            <label
                              for="writer-bio-${index}"
                              style="display:block;font-weight:600;margin-bottom:5px"
                            >
                              Bio
                            </label>

                            <textarea
                              id="writer-bio-${index}"
                              maxlength="2000"
                              rows="4"
                              placeholder="Writer সম্পর্কে সংক্ষিপ্ত পরিচিতি"
                              style="width:100%;box-sizing:border-box;padding:9px;border:1px solid #ccc;border-radius:6px"
                            >${esc(u.bio || "")}</textarea>
                          </div>

                          <div style="margin-bottom:12px">
                            <label
                              for="writer-photo-${index}"
                              style="display:block;font-weight:600;margin-bottom:5px"
                            >
                              Photo URL
                            </label>

                            <input
                              type="url"
                              id="writer-photo-${index}"
                              value="${esc(u.photo_url || "")}"
                              placeholder="https://example.com/photo.jpg"
                              style="width:100%;box-sizing:border-box;padding:9px;border:1px solid #ccc;border-radius:6px"
                            >
                          </div>

                          <div style="margin-bottom:12px">
                            <label
                              for="writer-website-${index}"
                              style="display:block;font-weight:600;margin-bottom:5px"
                            >
                              Website URL
                            </label>

                            <input
                              type="url"
                              id="writer-website-${index}"
                              value="${esc(u.website_url || "")}"
                              placeholder="https://example.com"
                              style="width:100%;box-sizing:border-box;padding:9px;border:1px solid #ccc;border-radius:6px"
                            >
                          </div>

                          <button
                            type="button"
                            class="mini"
                            onclick="saveUserWriterProfile(${index})"
                          >
                            Save Writer Profile
                          </button>
                        </div>
                      </details>
                    `}
                  </td>
                ` : ""}
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    `;

    if (window.lucide) lucide.createIcons();
  } catch (e) {
    msg("#userMsg", e.message);

    if (list) {
      list.innerHTML = `<p class="msg">${esc(e.message)}</p>`;
    }
  }
}

window.saveUserPermissions = async index => {
  if (!isMainAdmin()) {
    alert("শুধু Main Admin Permission পরিবর্তন করতে পারবেন।");
    return;
  }

  const user = users[index];

  if (!user || user.is_main_admin) return;

  const permissions = {};

  document.querySelectorAll(`[data-user-permission="${index}"]`).forEach(input => {
    if (input.checked) {
      permissions[input.dataset.key] = true;
    }
  });

  if (!confirm(`${user.email}-এর Permissions সংরক্ষণ করবেন?`)) return;

  try {
    await api("/api/users/" + encodeURIComponent(user.id) + "/permissions", {
      method: "PUT",
      body: JSON.stringify({ permissions })
    });

    msg("#userMsg", "Permissions সফলভাবে আপডেট হয়েছে।");

    await loadUsers();
  } catch (e) {
    msg("#userMsg", e.message);
  }
};

/* MAIN ADMIN: EDIT ANOTHER USER'S WRITER PROFILE */

window.saveUserWriterProfile = async index => {
  if (!isMainAdmin()) {
    alert("শুধু Main Admin অন্য User-এর Writer Profile পরিবর্তন করতে পারবেন।");
    return;
  }

  const user = users[index];

  if (!user || user.is_main_admin) {
    alert("এই User-এর Writer Profile এখানে পরিবর্তন করা যাবে না।");
    return;
  }

  const payload = {
    display_name: document.getElementById(`writer-display-${index}`)?.value.trim() || "",
    bio: document.getElementById(`writer-bio-${index}`)?.value.trim() || "",
    photo_url: document.getElementById(`writer-photo-${index}`)?.value.trim() || "",
    website_url: document.getElementById(`writer-website-${index}`)?.value.trim() || ""
  };

  if (!payload.display_name) {
    alert("Display Name দিতে হবে।");
    document.getElementById(`writer-display-${index}`)?.focus();
    return;
  }

  if (payload.display_name.length > 100) {
    alert("Display Name সর্বোচ্চ ১০০ অক্ষরের হতে পারবে।");
    return;
  }

  if (payload.bio.length > 2000) {
    alert("Bio সর্বোচ্চ ২০০০ অক্ষরের হতে পারবে।");
    return;
  }

  if (
    (payload.photo_url && !/^https?:\/\/.+/i.test(payload.photo_url)) ||
    (payload.website_url && !/^https?:\/\/.+/i.test(payload.website_url))
  ) {
    alert("Photo URL এবং Website URL অবশ্যই http:// অথবা https:// দিয়ে শুরু হতে হবে।");
    return;
  }

  if (!confirm(`${user.email}-এর Writer Profile সংরক্ষণ করবেন?`)) return;

  try {
    msg("#userMsg", "Writer Profile আপডেট হচ্ছে...");

    await api("/api/users/" + encodeURIComponent(user.id) + "/profile", {
      method: "PUT",
      body: JSON.stringify(payload)
    });

    msg("#userMsg", "Writer Profile সফলভাবে আপডেট হয়েছে।");

    await loadUsers();
  } catch (e) {
    msg("#userMsg", "Writer Profile Update Error: " + e.message);
  }
};

$("#userForm").onsubmit = async e => {
  e.preventDefault();

  if (!has("users_manage")) {
    msg("#userMsg", "User তৈরি করার অনুমতি আপনার নেই।");
    return;
  }

  try {
    await api("/api/users", {
      method: "POST",
      body: JSON.stringify({
        email: $("#newEmail").value,
        password: $("#newPass").value,
        role: $("#newRole").value
      })
    });

    msg("#userMsg", "User তৈরি হয়েছে।");

    $("#userForm").reset();

    await loadUsers();
  } catch (e) {
    msg("#userMsg", e.message);
  }
};

/* FOOTER SETTINGS — permission protected by backend */
const footerFieldIds = {
  tagline: "footerTaglineInput", description: "footerDescriptionInput",
  about_title: "footerAboutTitleInput", about_text: "footerAboutTextInput",
  email: "footerEmailInput", phone: "footerPhoneInput", address: "footerAddressInput",
  facebook: "footerFacebookInput", youtube: "footerYoutubeInput",
  instagram: "footerInstagramInput", linkedin: "footerLinkedinInput",
  copyright: "footerCopyrightInput"
};
async function loadFooterSettings() {
  if (!has("footer_manage")) return;
  msg("#footerMsg", "Footer settings loading...");
  try {
    const data = await api("/api/site-settings");
    const f = data.footer || {};
    Object.entries(footerFieldIds).forEach(([key,id]) => {
      const input = document.getElementById(id);
      if (input) input.value = f[key] || "";
    });
    [["show_news","footerShowNewsInput"],["show_about","footerShowAboutInput"],["show_contact","footerShowContactInput"],["show_social","footerShowSocialInput"]].forEach(([key,id]) => {
      const input = document.getElementById(id);
      if (input) input.checked = String(f[key] ?? "1") === "1";
    });
    msg("#footerMsg", "Footer settings loaded.");
  } catch (error) { msg("#footerMsg", "Load Error: " + error.message); }
}
$("#footerForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!has("footer_manage")) { msg("#footerMsg", "Footer edit permission required."); return; }
  const payload = {};
  Object.entries(footerFieldIds).forEach(([key,id]) => payload[key] = document.getElementById(id)?.value.trim() || "");
  [["show_news","footerShowNewsInput"],["show_about","footerShowAboutInput"],["show_contact","footerShowContactInput"],["show_social","footerShowSocialInput"]].forEach(([key,id]) => payload[key] = document.getElementById(id)?.checked ? "1" : "0");
  for (const key of ["facebook","youtube","instagram","linkedin"]) {
    if (payload[key] && !/^https:\/\//i.test(payload[key])) { msg("#footerMsg", key + " URL অবশ্যই https:// দিয়ে শুরু হতে হবে।"); return; }
  }
  const button = $("#footerSaveBtn");
  if (button) button.disabled = true;
  msg("#footerMsg", "Saving footer information...");
  try {
    await api("/api/site-settings", { method: "PUT", body: JSON.stringify(payload) });
    msg("#footerMsg", "Footer তথ্য সফলভাবে সংরক্ষণ হয়েছে। Website refresh করলে নতুন Footer দেখা যাবে।");
  } catch (error) { msg("#footerMsg", "Save Error: " + error.message); }
  finally { if (button) button.disabled = false; }
});
$("#footerReloadBtn")?.addEventListener("click", loadFooterSettings);

/* WEBSITE HEADER FEATURE TAXONOMY MANAGER */
let navigationFeatures=[],navigationTree=[];
const navId=()=>"nav-"+(crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(16).slice(2));
const navSafe=s=>esc(String(s??""));
function navCapture(){const host=$("#navigationTaxonomyEditor");if(!host)return;[...host.querySelectorAll(".nav-tax-category")].forEach((el,i)=>{const c=navigationTree[i];el.querySelectorAll(":scope > .nav-tax-head input").forEach(x=>c[x.dataset.field]=x.value.trim());[...el.querySelectorAll(".nav-tax-sub")].forEach((sub,j)=>sub.querySelectorAll("input").forEach(x=>c.subcategories[j][x.dataset.field]=x.value.trim()));});}
function navRender(){const host=$("#navigationTaxonomyEditor");if(!host)return;if(!navigationTree.length){host.innerHTML='<p class="muted">এখনো কোনো Category যোগ করা হয়নি।</p>';return;}host.innerHTML=navigationTree.map((c,i)=>'<div class="nav-tax-category" data-cat="'+i+'"><div class="nav-tax-head"><b>'+(i+1)+'</b><div class="nav-tax-names"><input data-field="title_bn" placeholder="Category বাংলা নাম" value="'+navSafe(c.title_bn)+'"><input data-field="title_en" placeholder="Category English name" value="'+navSafe(c.title_en)+'"></div><button type="button" class="mini delete" data-action="del-cat">×</button></div><div class="nav-tax-subs">'+(c.subcategories||[]).map((s,j)=>'<div class="nav-tax-sub" data-sub="'+j+'"><span>↳</span><input data-field="title_bn" placeholder="Sub-category বাংলা নাম" value="'+navSafe(s.title_bn)+'"><input data-field="title_en" placeholder="Sub-category English name" value="'+navSafe(s.title_en)+'"><button type="button" class="mini delete" data-action="del-sub">×</button></div>').join("")+'</div><button type="button" class="btn light nav-add-sub" data-action="add-sub">+ Sub-category যোগ করুন</button></div>').join("");}
function navTreeData(items){return(items||[]).map(c=>({id:c.id||navId(),title_bn:c.title_bn||"",title_en:c.title_en||"",subcategories:(c.subfeatures||[]).map(s=>({id:s.id||navId(),title_bn:s.title_bn||"",title_en:s.title_en||""}))}));}
function navTreePayload(items){return(items||[]).map(c=>({id:c.id||navId(),title_bn:c.title_bn||"",title_en:c.title_en||"",url:"",description_bn:"",description_en:"",enabled:true,subfeatures:(c.subcategories||[]).map(s=>({id:s.id||navId(),title_bn:s.title_bn||"",title_en:s.title_en||"",url:"",description_bn:"",description_en:"",enabled:true}))}));}
function resetNavigationFeatureForm(){$("#navigationFeatureForm")?.reset();$("#navigationFeatureId").value="";$("#navigationEnabled").checked=true;navigationTree=[];navRender();$("#navigationEditorTitle").textContent="মূল Feature যোগ করুন";$("#navigationSaveBtn").textContent="Save Feature";}
function renderNavigationFeatures(){const list=$("#navigationFeatureList"),count=$("#navigationFeatureCount");if(count)count.textContent=navigationFeatures.length+" items";if(!list)return;list.innerHTML=navigationFeatures.map((f,i)=>'<article class="navigation-feature-row"><div class="navigation-order">'+(i+1)+'</div><div class="navigation-feature-copy"><strong>'+navSafe(f.title_bn||f.title_en)+'</strong><p>'+navSafe(f.title_en||"")+'</p><div class="navigation-meta"><span>'+(f.subfeatures||[]).length+' Category</span><span>'+(f.enabled===false?"Hidden":"Live on website")+'</span></div></div><div class="actions"><button type="button" class="mini" onclick="editNavigationFeature(\''+navSafe(f.id)+'\')">Edit</button><button type="button" class="mini delete" onclick="deleteNavigationFeature(\''+navSafe(f.id)+'\')">Delete</button></div></article>').join("");}
async function loadNavigationFeatures(){try{const d=await api("/api/navigation-features");navigationFeatures=d.features||[];renderNavigationFeatures();}catch(e){msg("#navigationMsg",e.message);}}
window.editNavigationFeature=id=>{const f=navigationFeatures.find(x=>String(x.id)===String(id));if(!f)return;$("#navigationFeatureId").value=f.id;$("#navigationTitleBn").value=f.title_bn||"";$("#navigationTitleEn").value=f.title_en||"";$("#navigationEnabled").checked=f.enabled!==false;navigationTree=navTreeData(f.subfeatures);navRender();$("#navigationEditorTitle").textContent="মূল Feature সম্পাদনা";$("#navigationSaveBtn").textContent="Update Feature";};
window.deleteNavigationFeature=async id=>{if(!confirm("এই Feature Delete করবেন?"))return;const next=navigationFeatures.filter(x=>String(x.id)!==String(id));try{const r=await api("/api/navigation-features",{method:"PUT",body:JSON.stringify({features:next})});navigationFeatures=r.features||next;renderNavigationFeatures();}catch(e){msg("#navigationMsg",e.message);}};
$("#navigationAddCategory")?.addEventListener("click",()=>{navCapture();navigationTree.push({id:navId(),title_bn:"",title_en:"",subcategories:[]});navRender();});
$("#navigationTaxonomyEditor")?.addEventListener("input",e=>{const c=e.target.closest(".nav-tax-category");if(!c)return;const i=+c.dataset.cat,s=e.target.closest(".nav-tax-sub");if(s)navigationTree[i].subcategories[+s.dataset.sub][e.target.dataset.field]=e.target.value;else navigationTree[i][e.target.dataset.field]=e.target.value;});
$("#navigationTaxonomyEditor")?.addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(!b)return;navCapture();const c=b.closest(".nav-tax-category"),i=+c.dataset.cat;if(b.dataset.action==="del-cat")navigationTree.splice(i,1);if(b.dataset.action==="del-sub")navigationTree[i].subcategories.splice(+b.closest(".nav-tax-sub").dataset.sub,1);if(b.dataset.action==="add-sub")navigationTree[i].subcategories.push({id:navId(),title_bn:"",title_en:""});navRender();});
$("#navigationFeatureForm")?.addEventListener("submit",async e=>{e.preventDefault();if(!isMainAdmin()){msg("#navigationMsg","শুধু Main Admin এই অংশ পরিচালনা করতে পারবেন।");return;}navCapture();const bn=$("#navigationTitleBn").value.trim(),en=$("#navigationTitleEn").value.trim();if(!bn&&!en){msg("#navigationMsg","মূল Feature-এর বাংলা অথবা English নাম দিন।");return;}for(const c of navigationTree){if(!c.title_bn&&!c.title_en){msg("#navigationMsg","প্রতিটি Category-তে অন্তত একটি নাম দিন।");return;}for(const s of c.subcategories)if(!s.title_bn&&!s.title_en){msg("#navigationMsg","প্রতিটি Sub-category-তে অন্তত একটি নাম দিন।");return;}}const id=$("#navigationFeatureId").value||navId(),f={id,title_bn:bn,title_en:en,description_bn:"",description_en:"",url:"",enabled:$("#navigationEnabled").checked,subfeatures:navTreePayload(navigationTree)},next=[...navigationFeatures],i=next.findIndex(x=>String(x.id)===String(id));if(i<0)next.push(f);else next[i]=f;try{const r=await api("/api/navigation-features",{method:"PUT",body:JSON.stringify({features:next})});navigationFeatures=r.features||next;renderNavigationFeatures();resetNavigationFeatureForm();msg("#navigationMsg","Feature ও Category আপডেট হয়েছে।");}catch(err){msg("#navigationMsg",err.message);}});
$("#navigationReloadBtn")?.addEventListener("click",loadNavigationFeatures);$("#navigationResetBtn")?.addEventListener("click",resetNavigationFeatureForm);
/* START */

check();
