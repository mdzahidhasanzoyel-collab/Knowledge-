
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers
    }
  });

const cookie = (name, value, maxAge = 86400) =>
  `${name}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;

const randomId = () => crypto.randomUUID();

const hex = buffer =>
  [...new Uint8Array(buffer)]
    .map(x => x.toString(16).padStart(2, "0"))
    .join("");

async function digest(value) {
  return hex(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(value)
    )
  );
}

async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: 100000,
      hash: "SHA-256"
    },
    key,
    256
  );

  return `${salt}:${hex(bits)}`;
}

async function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;

  const separator = stored.indexOf(":");
  const salt = stored.slice(0, separator);

  return (await passwordHash(password, salt)) === stored;
}

async function body(req) {
  try {
    const data = await req.json();
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

function getCookie(req, name) {
  const raw = req.headers.get("Cookie") || "";

  const item = raw
    .split(";")
    .map(x => x.trim())
    .find(x => x.startsWith(name + "="));

  return item ? item.slice(name.length + 1) : "";
}

async function auth(req, env) {
  const token = getCookie(req, "knowledge_session");
  if (!token) return null;

  const row = await env.DB.prepare(`
    SELECT users.id, users.email, users.role
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ?
      AND sessions.expires_at > ?
  `)
    .bind(await digest(token), Date.now())
    .first();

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
  author_name: p.author_name || "",
  category: p.category,
  tags: p.tags,
  status: p.status,
  views: p.views,
  created_at: p.created_at,
  rating_average: Number(p.rating_average || 0),
  review_count: Number(p.review_count || 0)
});

async function getPublishedPost(env, slug) {
  return env.DB.prepare(`
    SELECT
      p.*,
      COALESCE((
        SELECT ROUND(AVG(r.rating), 1)
        FROM reviews r
        WHERE r.post_id = p.id
      ), 0) AS rating_average,
      (
        SELECT COUNT(*)
        FROM reviews r
        WHERE r.post_id = p.id
      ) AS review_count
    FROM posts p
    WHERE p.slug = ? AND p.status = 'published'
  `)
    .bind(slug)
    .first();
}

async function handleApi(req, env, url) {
  const path = url.pathname;
  const method = req.method;

  // Health check
  if (path === "/api/health" && method === "GET") {
    await env.DB.prepare("SELECT 1 AS ok").first();

    return json({
      ok: true,
      service: "Knowledge API",
      database: "connected"
    });
  }

  // First-time Admin Setup
  if (path === "/api/setup" && method === "POST") {
    let setupStage = "checking_database";

    try {
      if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
        return json({
          error: "Admin secrets are not configured."
        }, 500);
      }

      const count = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM users"
      ).first();

      if (Number(count?.n || 0) > 0) {
        return json({
          error: "Admin setup has already been completed."
        }, 403);
      }

      setupStage = "checking_credentials";

      const data = await body(req);
      const email = String(data.email || "").trim().toLowerCase();
      const configuredEmail = String(env.ADMIN_EMAIL).trim().toLowerCase();
      const submittedPassword = String(data.password || "");

      if (
        !email ||
        email !== configuredEmail ||
        submittedPassword !== String(env.ADMIN_PASSWORD)
      ) {
        return json({
          error: "Credentials do not match the configured admin credentials."
        }, 401);
      }

      setupStage = "generating_password_hash";

      const id = randomId();
      const stored = await passwordHash(
        submittedPassword,
        randomId()
      );

      setupStage = "creating_admin";

      await env.DB.prepare(`
        INSERT INTO users (id, email, password_hash, role)
        VALUES (?, ?, ?, 'admin')
      `)
        .bind(id, email, stored)
        .run();

      return json({
        ok: true,
        message: "Admin account created. You can now sign in."
      });

    } catch (error) {
      console.error("ADMIN SETUP ERROR", {
        stage: setupStage,
        message: String(error)
      });

      return json({
        error: "Admin setup failed. Check Worker logs for the exact error."
      }, 500);
    }
  }

  // Login
  if (path === "/api/login" && method === "POST") {
    const data = await body(req);
    const email = String(data.email || "").trim().toLowerCase();
    const password = String(data.password || "");

    const user = await env.DB.prepare(
      "SELECT * FROM users WHERE lower(email) = ?"
    )
      .bind(email)
      .first();

    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return json({
        error: "ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।"
      }, 401);
    }

    const token = randomId() + randomId();
    const expires = Date.now() + 7 * 86400000;

    await env.DB.prepare(`
      INSERT INTO sessions (token_hash, user_id, expires_at)
      VALUES (?, ?, ?)
    `)
      .bind(await digest(token), user.id, expires)
      .run();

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
        "DELETE FROM sessions WHERE token_hash = ?"
      )
        .bind(await digest(token))
        .run();
    }

    return json({ ok: true }, 200, {
      "set-cookie": cookie("knowledge_session", "", 0)
    });
  }

  // Current user
  if (path === "/api/me" && method === "GET") {
    const user = await auth(req, env);
    return user ? json({ user }) : json({ user: null });
  }

  // Public posts list
  if (path === "/api/posts" && method === "GET") {
    const admin = await auth(req, env);
    const status = url.searchParams.get("status");

    let rows;

    if (admin && status === "all") {
      rows = await env.DB.prepare(`
        SELECT
          p.*,
          COALESCE((
            SELECT ROUND(AVG(r.rating), 1)
            FROM reviews r
            WHERE r.post_id = p.id
          ), 0) AS rating_average,
          (
            SELECT COUNT(*)
            FROM reviews r
            WHERE r.post_id = p.id
          ) AS review_count
        FROM posts p
        ORDER BY p.created_at DESC
      `).all();
    } else {
      rows = await env.DB.prepare(`
        SELECT
          p.*,
          COALESCE((
            SELECT ROUND(AVG(r.rating), 1)
            FROM reviews r
            WHERE r.post_id = p.id
          ), 0) AS rating_average,
          (
            SELECT COUNT(*)
            FROM reviews r
            WHERE r.post_id = p.id
          ) AS review_count
        FROM posts p
        WHERE p.status = 'published'
        ORDER BY p.created_at DESC
      `).all();
    }

    return json({
      posts: (rows.results || []).map(cleanPost)
    });
  }

  // Public comments for one article
  const commentsMatch = path.match(/^\/api\/posts\/([^/]+)\/comments$/);

  if (commentsMatch && method === "GET") {
    const slug = decodeURIComponent(commentsMatch[1]);

    const post = await env.DB.prepare(`
      SELECT id FROM posts
      WHERE slug = ? AND status = 'published'
    `)
      .bind(slug)
      .first();

    if (!post) {
      return json({ error: "Post not found" }, 404);
    }

    const rows = await env.DB.prepare(`
      SELECT id, name, comment, created_at
      FROM comments
      WHERE post_id = ? AND status = 'approved'
      ORDER BY created_at DESC
      LIMIT 100
    `)
      .bind(post.id)
      .all();

    return json({
      comments: rows.results || []
    });
  }

  // Public reviews and rating summary for one article
  const reviewsMatch = path.match(/^\/api\/posts\/([^/]+)\/reviews$/);

  if (reviewsMatch && method === "GET") {
    const slug = decodeURIComponent(reviewsMatch[1]);

    const post = await env.DB.prepare(`
      SELECT id FROM posts
      WHERE slug = ? AND status = 'published'
    `)
      .bind(slug)
      .first();

    if (!post) {
      return json({ error: "Post not found" }, 404);
    }

    const [summary, rows] = await Promise.all([
      env.DB.prepare(`
        SELECT
          COALESCE(ROUND(AVG(rating), 1), 0) AS average,
          COUNT(*) AS total
        FROM reviews
        WHERE post_id = ?
      `)
        .bind(post.id)
        .first(),

      env.DB.prepare(`
        SELECT id, name, rating, review, created_at
        FROM reviews
        WHERE post_id = ?
        ORDER BY created_at DESC
        LIMIT 100
      `)
        .bind(post.id)
        .all()
    ]);

    return json({
      average: Number(summary?.average || 0),
      total: Number(summary?.total || 0),
      reviews: rows.results || []
    });
  }

  // Single published post
  if (
    path.startsWith("/api/posts/") &&
    method === "GET"
  ) {
    const slug = decodeURIComponent(path.split("/").pop());
    const row = await getPublishedPost(env, slug);

    if (!row) {
      return json({ error: "Post not found" }, 404);
    }

    await env.DB.prepare(
      "UPDATE posts SET views = views + 1 WHERE id = ?"
    )
      .bind(row.id)
      .run();

    return json({
      post: cleanPost({
        ...row,
        views: Number(row.views || 0) + 1
      })
    });
  }

  // Visitor tracking
  if (path === "/api/track" && method === "POST") {
    let visitor = getCookie(req, "knowledge_visitor");
    const fresh = !visitor;

    if (!visitor) visitor = randomId();

    const data = await body(req);

    await env.DB.prepare(`
      INSERT INTO page_views (visitor_id, path)
      VALUES (?, ?)
    `)
      .bind(
        visitor,
        String(data.path || "/").slice(0, 300)
      )
      .run();

    return json(
      { ok: true },
      200,
      fresh
        ? {
            "set-cookie":
              `knowledge_visitor=${visitor}; Secure; SameSite=Lax; Path=/; Max-Age=31536000`
          }
        : {}
    );
  }

  // Submit a public comment (supports both article and legacy URLs)
  const commentSubmitMatch = path.match(/^\/api\/posts\/([^/]+)\/comments$/);

  if (
    (path === "/api/comments" || commentSubmitMatch) &&
    method === "POST"
  ) {
    const data = await body(req);

    const slug = commentSubmitMatch
      ? decodeURIComponent(commentSubmitMatch[1])
      : String(data.slug || "").trim();

    const name = String(data.name || "").trim();
    const comment = String(data.comment || "").trim();

    if (!slug || !name || !comment) {
      return json({
        error: "নাম, Article এবং মন্তব্য লিখুন।"
      }, 400);
    }

    if (name.length > 80 || comment.length > 3000) {
      return json({
        error: "নাম সর্বোচ্চ ৮০ এবং মন্তব্য সর্বোচ্চ ৩০০০ অক্ষরের হতে পারবে।"
      }, 400);
    }

    const post = await env.DB.prepare(`
      SELECT id FROM posts
      WHERE slug = ? AND status = 'published'
    `)
      .bind(slug)
      .first();

    if (!post) {
      return json({ error: "Post not found" }, 404);
    }

    const id = randomId();

    // NEW COMMENTS ARE PUBLISHED AUTOMATICALLY
    await env.DB.prepare(`
      INSERT INTO comments (id, post_id, name, comment, status)
      VALUES (?, ?, ?, ?, 'approved')
    `)
      .bind(id, post.id, name, comment)
      .run();

    return json({
      ok: true,
      id,
      message: "আপনার মন্তব্য প্রকাশিত হয়েছে।"
    }, 201);
  }

  // Submit a public review and rating (supports both article and legacy URLs)
  const reviewSubmitMatch = path.match(/^\/api\/posts\/([^/]+)\/reviews$/);

  if (
    (path === "/api/reviews" || reviewSubmitMatch) &&
    method === "POST"
  ) {
    const data = await body(req);

    const slug = reviewSubmitMatch
      ? decodeURIComponent(reviewSubmitMatch[1])
      : String(data.slug || "").trim();

    const name = String(data.name || "").trim();
    const review = String(data.review || "").trim();
    const rating = Number(data.rating);

    if (
      !slug ||
      !name ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      return json({
        error: "নাম, Article এবং ১ থেকে ৫ স্টারের রেটিং দিন।"
      }, 400);
    }

    if (name.length > 80 || review.length > 2000) {
      return json({
        error: "নাম সর্বোচ্চ ৮০ এবং Review সর্বোচ্চ ২০০০ অক্ষরের হতে পারবে।"
      }, 400);
    }

    const post = await env.DB.prepare(`
      SELECT id FROM posts
      WHERE slug = ? AND status = 'published'
    `)
      .bind(slug)
      .first();

    if (!post) {
      return json({ error: "Post not found" }, 404);
    }

    const id = randomId();

    await env.DB.prepare(`
      INSERT INTO reviews (id, post_id, name, rating, review)
      VALUES (?, ?, ?, ?, ?)
    `)
      .bind(id, post.id, name, rating, review)
      .run();

    const summary = await env.DB.prepare(`
      SELECT
        ROUND(AVG(rating), 1) AS average,
        COUNT(*) AS total
      FROM reviews
      WHERE post_id = ?
    `)
      .bind(post.id)
      .first();

    return json({
      ok: true,
      id,
      average: Number(summary?.average || 0),
      total: Number(summary?.total || 0)
    }, 201);
  }

  // Remaining API routes require authentication
  const admin = await auth(req, env);

  if (!admin) {
    return json({ error: "Unauthorized" }, 401);
  }

  // Dashboard statistics
  if (path === "/api/stats" && method === "GET") {
    const [
      posts,
      published,
      views,
      visitors,
      recent,
      pendingComments,
      reviews
    ] = await Promise.all([
      env.DB.prepare(
        "SELECT COUNT(*) AS n FROM posts"
      ).first(),

      env.DB.prepare(
        "SELECT COUNT(*) AS n FROM posts WHERE status = 'published'"
      ).first(),

      env.DB.prepare(
        "SELECT COUNT(*) AS n FROM page_views"
      ).first(),

      env.DB.prepare(
        "SELECT COUNT(DISTINCT visitor_id) AS n FROM page_views"
      ).first(),

      env.DB.prepare(`
        SELECT id, title_bn, slug, views, status, created_at
        FROM posts
        ORDER BY created_at DESC
        LIMIT 5
      `).all(),

      env.DB.prepare(
        "SELECT COUNT(*) AS n FROM comments WHERE status = 'pending'"
      ).first(),

      env.DB.prepare(
        "SELECT COUNT(*) AS n FROM reviews"
      ).first()
    ]);

    return json({
      posts: posts.n,
      published: published.n,
      views: views.n,
      visitors: visitors.n,
      pending_comments: pendingComments.n,
      reviews: reviews.n,
      recent: recent.results || []
    });
  }

  // Admin: list comments
  if (path === "/api/comments" && method === "GET") {
    const status = url.searchParams.get("status") || "pending";

    let rows;

    if (status === "all") {
      rows = await env.DB.prepare(`
        SELECT
          comments.*,
          posts.title_bn,
          posts.slug
        FROM comments
        JOIN posts ON posts.id = comments.post_id
        ORDER BY comments.created_at DESC
        LIMIT 200
      `).all();
    } else {
      rows = await env.DB.prepare(`
        SELECT
          comments.*,
          posts.title_bn,
          posts.slug
        FROM comments
        JOIN posts ON posts.id = comments.post_id
        WHERE comments.status = ?
        ORDER BY comments.created_at DESC
        LIMIT 200
      `)
        .bind(status === "approved" ? "approved" : "pending")
        .all();
    }

    return json({
      comments: rows.results || []
    });
  }

  // Admin: approve or reject a comment
  const commentActionMatch = path.match(/^\/api\/comments\/([^/]+)\/(approve|reject)$/);

  if (commentActionMatch && method === "POST") {
    const id = decodeURIComponent(commentActionMatch[1]);
    const action = commentActionMatch[2];
    const status = action === "approve" ? "approved" : "rejected";

    await env.DB.prepare(`
      UPDATE comments
      SET status = ?
      WHERE id = ?
    `)
      .bind(status, id)
      .run();

    return json({ ok: true, status });
  }

  // Admin: delete a comment
  const commentDeleteMatch = path.match(/^\/api\/comments\/([^/]+)$/);

  if (commentDeleteMatch && method === "DELETE") {
    const id = decodeURIComponent(commentDeleteMatch[1]);

    await env.DB.prepare(
      "DELETE FROM comments WHERE id = ?"
    )
      .bind(id)
      .run();

    return json({ ok: true });
  }

  // Admin: list reviews
  if (path === "/api/reviews" && method === "GET") {
    const rows = await env.DB.prepare(`
      SELECT
        reviews.*,
        posts.title_bn,
        posts.slug
      FROM reviews
      JOIN posts ON posts.id = reviews.post_id
      ORDER BY reviews.created_at DESC
      LIMIT 200
    `).all();

    return json({
      reviews: rows.results || []
    });
  }

  // Admin: delete a review
  const reviewDeleteMatch = path.match(/^\/api\/reviews\/([^/]+)$/);

  if (reviewDeleteMatch && method === "DELETE") {
    const id = decodeURIComponent(reviewDeleteMatch[1]);

    await env.DB.prepare(
      "DELETE FROM reviews WHERE id = ?"
    )
      .bind(id)
      .run();

    return json({ ok: true });
  }

  // Create post
  if (path === "/api/posts" && method === "POST") {
    const p = await body(req);
    const id = randomId();

    const slug = String(
      p.slug || p.title_bn || p.title_en || id
    )
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}-]+/gu, "-")
      .replace(/^-+|-+$/g, "") || id.slice(0, 8);

    try {
      await env.DB.prepare(`
        INSERT INTO posts (
          id, title_bn, title_en, slug,
          excerpt_bn, excerpt_en,
          body_bn, body_en, image,
          author_name, category, tags, status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
        .bind(
          id,
          p.title_bn || "নতুন পোস্ট",
          p.title_en || "",
          slug,
          p.excerpt_bn || "",
          p.excerpt_en || "",
          p.body_bn || "",
          p.body_en || "",
          p.image || "",
          String(p.author_name || "").trim().slice(0, 100),
          p.category || "সাধারণ",
          p.tags || "",
          p.status === "published" ? "published" : "draft"
        )
        .run();

      return json({ ok: true, id, slug });

    } catch (error) {
      console.error("CREATE POST ERROR", String(error));

      return json({
        error: "এই slug আগে থেকেই আছে অথবা তথ্য অসম্পূর্ণ।"
      }, 400);
    }
  }

  // Update post
  if (
    path.startsWith("/api/posts/") &&
    method === "PUT"
  ) {
    const id = decodeURIComponent(path.split("/").pop());
    const p = await body(req);

    await env.DB.prepare(`
      UPDATE posts SET
        title_bn = ?,
        title_en = ?,
        slug = ?,
        excerpt_bn = ?,
        excerpt_en = ?,
        body_bn = ?,
        body_en = ?,
        image = ?,
        author_name = ?,
        category = ?,
        tags = ?,
        status = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `)
      .bind(
        p.title_bn || "",
        p.title_en || "",
        p.slug || "",
        p.excerpt_bn || "",
        p.excerpt_en || "",
        p.body_bn || "",
        p.body_en || "",
        p.image || "",
        String(p.author_name || "").trim().slice(0, 100),
        p.category || "সাধারণ",
        p.tags || "",
        p.status === "published" ? "published" : "draft",
        id
      )
      .run();

    return json({ ok: true });
  }

  // Delete post
  if (
    path.startsWith("/api/posts/") &&
    method === "DELETE"
  ) {
    const id = decodeURIComponent(path.split("/").pop());

    await env.DB.prepare(
      "DELETE FROM posts WHERE id = ?"
    )
      .bind(id)
      .run();

    return json({ ok: true });
  }

  // List users
  if (path === "/api/users" && method === "GET") {
    const rows = await env.DB.prepare(`
      SELECT id, email, role, created_at
      FROM users
      ORDER BY created_at
    `).all();

    return json({
      users: rows.results || []
    });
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
      const stored = await passwordHash(password, randomId());

      await env.DB.prepare(`
        INSERT INTO users (id, email, password_hash, role)
        VALUES (?, ?, ?, ?)
      `)
        .bind(
          randomId(),
          email,
          stored,
          p.role === "editor" ? "editor" : "admin"
        )
        .run();

      return json({ ok: true });

    } catch (error) {
      console.error("CREATE USER ERROR", String(error));

      return json({
        error: "এই ইমেইলটি আগে থেকেই আছে অথবা User তৈরি করা যায়নি।"
      }, 400);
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

      } catch (error) {
        console.error("API ERROR", {
          path: url.pathname,
          method: req.method,
          message: String(error),
          stack: error?.stack
        });

        return json({
          error: "Server error"
        }, 500);
      }
    }

    return env.ASSETS.fetch(req);
  }
};
