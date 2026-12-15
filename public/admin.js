
const $ = s => document.querySelector(s);

let currentUser = null;
let posts = [];

async function api(path, opts = {}) {
  const r = await fetch(path, {
    ...opts,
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
  $(el).textContent = t;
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

async function check() {
  try {
    const d = await api("/api/me");

    if (d.user) {
      currentUser = d.user;
      showApp();
    }
  } catch {}
}

function showApp() {
  $("#loginView").classList.add("hidden");
  $("#appView").classList.remove("hidden");

  $("#adminEmail").textContent = currentUser.email;

  loadDashboard();
  loadPosts();

  if (window.lucide) lucide.createIcons();
}

/* LOGIN */

$("#loginBtn").onclick = async () => {
  try {
    const d = await api("/api/login", {
      method: "POST",
      body: JSON.stringify({
        email: $("#email").value.trim().toLowerCase(),
        password: $("#password").value
      })
    });

    currentUser = {
      email: d.email,
      role: d.role
    };

    showApp();
  } catch (e) {
    msg("#loginMsg", e.message);
  }
};

$("#setupBtn").onclick = async () => {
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
};

$("#logoutBtn").onclick = async () => {
  try {
    await api("/api/logout", { method: "POST" });
  } finally {
    location.reload();
  }
};

/* NAVIGATION */

const pageTitles = {
  dashboard: "Dashboard",
  posts: "All Posts",
  editor: "Article Editor",
  comments: "Comments Moderation",
  reviews: "Reviews & Ratings",
  users: "Users & Roles"
};

function go(page) {
  document.querySelectorAll(".page").forEach(x => {
    x.classList.add("hidden");
  });

  const target = $("#" + page + "Page");

  if (!target) return;

  target.classList.remove("hidden");

  document.querySelectorAll(".nav[data-page]").forEach(x => {
    x.classList.toggle("active", x.dataset.page === page);
  });

  $("#pageTitle").textContent = pageTitles[page] || page;

  if (page === "dashboard") loadDashboard();
  if (page === "posts") loadPosts();
  if (page === "comments") loadComments();
  if (page === "reviews") loadReviews();
  if (page === "users") loadUsers();

  if (window.lucide) lucide.createIcons();
}

document.querySelectorAll(".nav[data-page]").forEach(b => {
  b.onclick = () => go(b.dataset.page);
});

document.querySelectorAll("[data-goto]").forEach(b => {
  b.onclick = () => {
    resetForm();
    go(b.dataset.goto);
  };
});

/* DASHBOARD */

async function loadDashboard() {
  try {
    const d = await api("/api/stats");

    $("#mViews").textContent = d.views ?? 0;
    $("#mVisitors").textContent = d.visitors ?? 0;
    $("#mPosts").textContent = d.posts ?? 0;
    $("#mPublished").textContent = d.published ?? 0;

    $("#mPendingComments").textContent =
      d.pending_comments ?? 0;

    $("#mReviews").textContent = d.reviews ?? 0;

    $("#recentList").innerHTML = table(d.recent);

  } catch (e) {
    console.error(e);
  }
}

/* POSTS */

async function loadPosts() {
  try {
    const d = await api("/api/posts?status=all");

    posts = d.posts || [];

    $("#allPosts").innerHTML = table(posts);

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
        ${rows.map(p => `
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
                <button class="mini" onclick="editPost('${esc(p.id)}')">
                  Edit
                </button>
                <button class="mini delete" onclick="deletePost('${esc(p.id)}')">
                  Delete
                </button>
              </div>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function resetForm() {
  $("#postForm").reset();

  $("#postId").value = "";
  $("#category").value = "সাধারণ";
  $("#editorTitle").textContent = "Write a new article";

  msg("#editorMsg", "");
}

window.editPost = id => {
  const p = posts.find(x => x.id === id);

  if (!p) return;

  go("editor");

  $("#postId").value = p.id;

  const fields = {
    titleBn: p.title_bn,
    titleEn: p.title_en,
    slug: p.slug,
    category: p.category,
    authorName: p.author_name,
    image: p.image,
    excerptBn: p.excerpt_bn,
    excerptEn: p.excerpt_en,
    bodyBn: p.body_bn,
    bodyEn: p.body_en,
    tags: p.tags
  };

  for (const [k, v] of Object.entries(fields)) {
    $("#" + k).value = v || "";
  }

  $("#editorTitle").textContent = "Edit article";
};

window.deletePost = async id => {
  if (!confirm("এই পোস্টটি স্থায়ীভাবে Delete করবেন?")) return;

  try {
    await api("/api/posts/" + encodeURIComponent(id), {
      method: "DELETE"
    });

    await loadPosts();
    loadDashboard();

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
    author_name: $("#authorName").value,
    image: $("#image").value,
    excerpt_bn: $("#excerptBn").value,
    excerpt_en: $("#excerptEn").value,
    body_bn: $("#bodyBn").value,
    body_en: $("#bodyEn").value,
    tags: $("#tags").value,
    status
  };
}

async function savePost(status) {
  const p = formData(status);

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
      status === "published"
        ? "পোস্ট প্রকাশিত হয়েছে।"
        : "Draft সংরক্ষিত হয়েছে।"
    );

    resetForm();

    await loadPosts();
    loadDashboard();

    go("posts");

  } catch (e) {
    msg("#editorMsg", e.message);
  }
}

$("#postForm").onsubmit = e => {
  e.preventDefault();
  savePost("published");
};

$("#draftBtn").onclick = () => savePost("draft");

/* COMMENTS MODERATION */

async function loadComments() {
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
                  ${c.status !== "approved" ? `
                    <button class="mini" onclick="approveComment('${esc(c.id)}')">
                      Approve
                    </button>
                  ` : ""}
                  ${c.status !== "rejected" ? `
                    <button class="mini" onclick="rejectComment('${esc(c.id)}')">
                      Reject
                    </button>
                  ` : ""}
                  <button class="mini delete" onclick="deleteComment('${esc(c.id)}')">
                    Delete
                  </button>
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
  try {
    await api("/api/comments/" + encodeURIComponent(id) + "/approve", {
      method: "POST"
    });

    await loadComments();
    loadDashboard();

  } catch (e) {
    alert(e.message);
  }
};

window.rejectComment = async id => {
  try {
    await api("/api/comments/" + encodeURIComponent(id) + "/reject", {
      method: "POST"
    });

    await loadComments();
    loadDashboard();

  } catch (e) {
    alert(e.message);
  }
};

window.deleteComment = async id => {
  if (!confirm("এই মন্তব্যটি Delete করবেন?")) return;

  try {
    await api("/api/comments/" + encodeURIComponent(id), {
      method: "DELETE"
    });

    await loadComments();
    loadDashboard();

  } catch (e) {
    alert(e.message);
  }
};

/* REVIEWS MANAGEMENT */

async function loadReviews() {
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
                <button class="mini delete" onclick="deleteReview('${esc(r.id)}')">
                  Delete
                </button>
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
  if (!confirm("এই Review টি স্থায়ীভাবে Delete করবেন?")) return;

  try {
    await api("/api/reviews/" + encodeURIComponent(id), {
      method: "DELETE"
    });

    await loadReviews();
    loadDashboard();

  } catch (e) {
    alert(e.message);
  }
};

/* USERS & ROLES */

async function loadUsers() {
  try {
    const d = await api("/api/users");

    $("#usersList").innerHTML = `
      <table class="table">
        <thead>
          <tr>
            <th>Email</th>
            <th>Role</th>
            <th>Created</th>
          </tr>
        </thead>
        <tbody>
          ${(d.users || []).map(u => `
            <tr>
              <td>${esc(u.email)}</td>
              <td>${esc(u.role)}</td>
              <td>${dateFormat(u.created_at)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;

  } catch (e) {
    msg("#userMsg", e.message);
  }
}

$("#userForm").onsubmit = async e => {
  e.preventDefault();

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

    loadUsers();

  } catch (e) {
    msg("#userMsg", e.message);
  }
};

/* START */

check();
