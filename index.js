
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...headers
    }
  });

const cookie = (name, value, maxAge = 86400) =>
  `${name}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;

const randomId = () => crypto.randomUUID();

const hex = b =>
  [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");

async function digest(text) {
  return hex(await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  ));
}

async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: new TextEncoder().encode(salt),
    iterations: 210000,
    hash: "SHA-256"
  }, key, 256);

  return `${salt}:${hex(bits)}`;
}

async function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt] = stored.split(":");
  return (await passwordHash(password, salt)) === stored;
}

async function body(req) {
  try {
    return await req.json();
  } catch {
    return {};
  }
}

function getCookie(req, name) {
  const raw = req.headers.get("Cookie") || "";
  const item = raw.split(";")
    .map(x => x.trim())
    .find(x => x.startsWith(name + "="));

  return item ? item.slice(name.length + 1) : "";
}

async function auth(req, env) {
  const token = getCookie(req, "knowledge_session");
  if (!token) return null;

  const row = await env.DB.prepare(
    `SELECT users.id, users.email, users.role
     FROM sessions JOIN users ON users.id=sessions.user_id
     WHERE sessions.token_hash=? AND sessions.expires_at>?`
  ).bind(await digest(token), Date.now()).first();

  return row || null;
}

const cleanPost = p => ({
  id: p.id,
  title_bn: p.title_bn,
  title_en: p.title_en,
  slug: p.slug,
  excerpt_bn: p.excerpt_bn,
  excerpt_en: p.excerpt_en,
  body_bn: p.body_bn,
  body_en: p.body_en,
  image: p.image,
  category: p.category,
  tags: p.tags,
  status: p.status,
  views: p.views,
  created_at: p.created_at
});

async function handleApi(req, env, url) {
  const path = url.pathname;
  const method = req.method;

  // API and database health check
  if (path === "/api/health" && method === "GET") {
    await env.DB.prepare("SELECT 1 AS ok").first();
    return json({
      ok: true,
      service: "Knowledge API",
      database: "connected"
    });
  }

  // First-time admin setup
  if (path === "/api/setup" && method === "POST") {
    const count = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM users"
    ).first();

    if (count.n > 0) {
      return json({
        error: "Admin setup has already been completed."
      }, 403);
    }

    if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
      return json({
        error: "Admin secrets are not configured."
      }, 500);
    }

    const data = await body(req);
    const email = String(data.email || "").trim().toLowerCase();
    const configuredEmail = String(env.ADMIN_EMAIL).trim().toLowerCase();
    const submittedPassword = String(data.password || "");

    // Safe diagnostic: never logs actual credentials
    console.log("ADMIN CHECK", {
      emailExists: !!env.ADMIN_EMAIL,
      passwordExists: !!env.ADMIN_PASSWORD,
      emailMatches: email === configuredEmail,
      passwordMatches: submittedPassword === String(env.ADMIN_PASSWORD)
    });

    if (
      email !== configuredEmail ||
      submittedPassword !== String(env.ADMIN_PASSWORD)
    ) {
      return json({
        error: "Credentials do not match the configured admin credentials."
      }, 401);
    }

    const id = randomId();
    const stored = await passwordHash(submittedPassword, randomId());

    await env.DB.prepare(
      "INSERT INTO users(id,email,password_hash,role) VALUES(?,?,?,'admin')"
    ).bind(id, email, stored).run();

    return json({
      ok: true,
      message: "Admin account created. You can now sign in."
    });
  }

  // Login
  if (path === "/api/login" && method === "POST") {
    const data = await body(req);
    const email = String(data.email || "").trim().toLowerCase();

    const user = await env.DB.prepare(
      "SELECT * FROM users WHERE lower(email)=?"
    ).bind(email).first();

    if (
      !user ||
      !(await verifyPassword(String(data.password || ""), user.password_hash))
    ) {
      return json({
        error: "ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।"
      }, 401);
    }

    const token = randomId() + randomId();
    const expires = Date.now() + 7 * 86400000;

    await env.DB.prepare(
      "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)"
    ).bind(await digest(token), user.id, expires).run();

    return json({
      ok: true,
      email: user.email,
      role: user.role
    }, 200, {
      "set-cookie": cookie("knowledge_session", token, 604800)
    });
  }

  // Logout
  if (path === "/api/logout" && method === "POST") {
    const token = getCookie(req, "knowledge_session");

    if (token) {
      await env.DB.prepare(
        "DELETE FROM sessions WHERE token_hash=?"
      ).bind(await digest(token)).run();
    }

    return json({ ok: true }, 200, {
      "set-cookie": cookie("knowledge_session", "", 0)
    });
  }

  // Current user
  if (path === "/api/me") {
    const user = await auth(req, env);
    return user ? json({ user }) : json({ user: null });
  }

  // Public and admin posts list
  if (path === "/api/posts" && method === "GET") {
    const admin = await auth(req, env);
    const status = url.searchParams.get("status");

    let rows;

    if (admin && status === "all") {
      rows = await env.DB.prepare(
        "SELECT * FROM posts ORDER BY created_at DESC"
      ).all();
    } else {
      rows = await env.DB.prepare(
        "SELECT * FROM posts WHERE status='published' ORDER BY created_at DESC"
      ).all();
    }

    return json({ posts: rows.results.map(cleanPost) });
  }

  // Single published post
  if (path.startsWith("/api/posts/") && method === "GET") {
    const slug = decodeURIComponent(path.split("/").pop());

    const row = await env.DB.prepare(
      "SELECT * FROM posts WHERE slug=? AND status='published'"
    ).bind(slug).first();

    if (!row) return json({ error: "Post not found" }, 404);

    await env.DB.prepare(
      "UPDATE posts SET views=views+1 WHERE id=?"
    ).bind(row.id).run();

    return json({
      post: cleanPost({ ...row, views: row.views + 1 })
    });
  }

  // Visitor tracking
  if (path === "/api/track" && method === "POST") {
    let visitor = getCookie(req, "knowledge_visitor");
    const fresh = !visitor;

    if (!visitor) visitor = randomId();

    const data = await body(req);

    await env.DB.prepare(
      "INSERT INTO page_views(visitor_id,path) VALUES(?,?)"
    ).bind(visitor, String(data.path || "/").slice(0, 300)).run();

    return json({ ok: true }, 200, fresh ? {
      "set-cookie": `knowledge_visitor=${visitor}; Secure; SameSite=Lax; Path=/; Max-Age=31536000`
    } : {});
  }

  // All remaining routes require login
  const admin = await auth(req, env);
  if (!admin) return json({ error: "Unauthorized" }, 401);

  // Dashboard statistics
  if (path === "/api/stats") {
    const [posts, published, views, visitors, recent] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) n FROM posts").first(),
      env.DB.prepare("SELECT COUNT(*) n FROM posts WHERE status='published'").first(),
      env.DB.prepare("SELECT COUNT(*) n FROM page_views").first(),
      env.DB.prepare("SELECT COUNT(DISTINCT visitor_id) n FROM page_views").first(),
      env.DB.prepare(
        "SELECT id,title_bn,slug,views,status,created_at FROM posts ORDER BY created_at DESC LIMIT 5"
      ).all()
    ]);

    return json({
      posts: posts.n,
      published: published.n,
      views: views.n,
      visitors: visitors.n,
      recent: recent.results
    });
  }

  // Create post
  if (path === "/api/posts" && method === "POST") {
    const p = await body(req);
    const id = randomId();

    const slug = String(
      p.slug || p.title_bn || p.title_en || id
    ).toLowerCase().trim()
      .replace(/[^\p{L}\p{N}-]+/gu, "-")
      .replace(/^-+|-+$/g, "") || id.slice(0, 8);

    try {
      await env.DB.prepare(`
        INSERT INTO posts(
          id,title_bn,title_en,slug,excerpt_bn,excerpt_en,
          body_bn,body_en,image,category,tags,status
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
      `).bind(
        id,
        p.title_bn || "নতুন পোস্ট",
        p.title_en || "",
        slug,
        p.excerpt_bn || "",
        p.excerpt_en || "",
        p.body_bn || "",
        p.body_en || "",
        p.image || "",
        p.category || "সাধারণ",
        p.tags || "",
        p.status === "published" ? "published" : "draft"
      ).run();

      return json({ ok: true, id, slug });
    } catch (e) {
      return json({
        error: "এই slug আগে থেকেই আছে অথবা তথ্য অসম্পূর্ণ।"
      }, 400);
    }
  }

  // Update post
  if (path.startsWith("/api/posts/") && method === "PUT") {
    const id = path.split("/").pop();
    const p = await body(req);

    await env.DB.prepare(`
      UPDATE posts SET
        title_bn=?,title_en=?,slug=?,excerpt_bn=?,excerpt_en=?,
        body_bn=?,body_en=?,image=?,category=?,tags=?,status=?,
        updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).bind(
      p.title_bn || "",
      p.title_en || "",
      p.slug || "",
      p.excerpt_bn || "",
      p.excerpt_en || "",
      p.body_bn || "",
      p.body_en || "",
      p.image || "",
      p.category || "সাধারণ",
      p.tags || "",
      p.status === "published" ? "published" : "draft",
      id
    ).run();

    return json({ ok: true });
  }

  // Delete post
  if (path.startsWith("/api/posts/") && method === "DELETE") {
    await env.DB.prepare(
      "DELETE FROM posts WHERE id=?"
    ).bind(path.split("/").pop()).run();

    return json({ ok: true });
  }

  // List users
  if (path === "/api/users" && method === "GET") {
    const rows = await env.DB.prepare(
      "SELECT id,email,role,created_at FROM users ORDER BY created_at"
    ).all();

    return json({ users: rows.results });
  }

  // Create user
  if (path === "/api/users" && method === "POST") {
    const p = await body(req);
    const email = String(p.email || "").trim().toLowerCase();
    const password = String(p.password || "");

    if (!email || password.length < 10) {
      return json({
        error: "ইমেইল ও কমপক্ষে ১০ অক্ষরের পাসওয়ার্ড দিন।"
      }, 400);
    }

    try {
      await env.DB.prepare(
        "INSERT INTO users(id,email,password_hash,role) VALUES(?,?,?,?)"
      ).bind(
        randomId(),
        email,
        await passwordHash(password, randomId()),
        p.role === "editor" ? "editor" : "admin"
      ).run();

      return json({ ok: true });
    } catch {
      return json({ error: "এই ইমেইলটি আগে থেকেই আছে।" }, 400);
    }
  }

  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);

    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(req, env, url);
      } catch (e) {
        return json({
          error: "Server error",
          detail: env.ENVIRONMENT === "development" ? String(e) : undefined
        }, 500);
      }
    }

    return env.ASSETS.fetch(req);
  }
};
