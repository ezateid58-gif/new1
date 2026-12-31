import { books } from "../../netlify/functions/books.mjs";

const SESSION_COOKIE = "rafoof_session";
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const PASSWORD_ITERATIONS = 310000;
const encoder = new TextEncoder();
const allowedTopics = new Set(["اقتراح كتاب", "استفسار", "مشكلة تقنية", "أخرى"]);

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers
    }
  });
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, "0")).join("");
}

function randomHex(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return hex(bytes);
}

async function sha256(value) {
  return hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

function cookieValue(request) {
  const prefix = `${SESSION_COOKIE}=`;
  const pair = (request.headers.get("Cookie") || "")
    .split(";")
    .map(item => item.trim())
    .find(item => item.startsWith(prefix));
  return pair ? pair.slice(prefix.length) : null;
}

function sessionCookie(request, token, maxAge) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`;
}

function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  return !origin || new URL(origin).origin === new URL(request.url).origin;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function validEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

async function hashPassword(password) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PASSWORD_ITERATIONS },
    key,
    256
  );
  return `pbkdf2_sha256$${PASSWORD_ITERATIONS}$${hex(salt)}$${hex(bits)}`;
}

async function passwordMatches(password, stored) {
  const [algorithm, iterationsText, saltHex, expected] = stored.split("$");
  const iterations = Number(iterationsText);
  if (algorithm !== "pbkdf2_sha256" || !Number.isInteger(iterations) || !saltHex || !expected) return false;
  const salt = Uint8Array.from(saltHex.match(/.{2}/g) || [], pair => Number.parseInt(pair, 16));
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const actual = hex(await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256
  ));
  if (actual.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < actual.length; index += 1) {
    difference |= actual.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return difference === 0;
}

async function signedInUser(request, db) {
  const token = cookieValue(request);
  if (!token) return null;
  return db.prepare(`
    SELECT users.id, users.name, users.email
    FROM reader_sessions
    JOIN users ON users.id = reader_sessions.user_id
    WHERE reader_sessions.token_hash = ?1
      AND julianday(reader_sessions.expires_at) > julianday('now')
    LIMIT 1
  `).bind(await sha256(token)).first();
}

async function createSession(userId, request, db) {
  const token = randomHex(32);
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  await db.prepare(`
    INSERT INTO reader_sessions (token_hash, user_id, expires_at)
    VALUES (?1, ?2, ?3)
  `).bind(await sha256(token), userId, expiresAt).run();
  return sessionCookie(request, token, SESSION_SECONDS);
}

async function sendVerificationEmail(request, user, env, db) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new Error("EMAIL_SERVICE_NOT_CONFIGURED");
  const token = randomHex(32);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await db.prepare(`
    INSERT INTO email_verifications (user_id, token_hash, expires_at, last_sent_at)
    VALUES (?1, ?2, ?3, CURRENT_TIMESTAMP)
    ON CONFLICT (user_id) DO UPDATE SET
      token_hash = excluded.token_hash,
      expires_at = excluded.expires_at,
      last_sent_at = CURRENT_TIMESTAMP
  `).bind(user.id, await sha256(token), expiresAt).run();

  const verifyUrl = new URL("/api/auth/verify", request.url);
  verifyUrl.searchParams.set("token", token);
  const greeting = escapeHtml(user.name);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [user.email],
      subject: "أكّدي بريدك الإلكتروني في رفوف",
      text: `مرحبًا ${user.name}،\n\nلتأكيد بريدك الإلكتروني وفتح حسابك في رفوف، افتحي الرابط التالي خلال 24 ساعة:\n${verifyUrl}\n\nإذا لم تنشئي هذا الحساب، يمكنك تجاهل هذه الرسالة.`,
      html: `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.9;color:#292a25"><h2>أهلًا ${greeting}،</h2><p>اضغطي الزر لتأكيد بريدك الإلكتروني وفتح حسابك في رفوف. الرابط صالح لمدة 24 ساعة.</p><p><a href="${verifyUrl}" style="display:inline-block;padding:12px 20px;background:#30342b;color:white;text-decoration:none;border-radius:6px">تأكيد البريد الإلكتروني</a></p><p>إذا لم تنشئي هذا الحساب، يمكنك تجاهل هذه الرسالة.</p></div>`
    })
  });
  if (!response.ok) throw new Error(`EMAIL_PROVIDER_ERROR_${response.status}`);
}

async function parseContact(request) {
  const contentType = request.headers.get("Content-Type") || "";
  if (contentType.includes("application/json")) return readJson(request);
  const form = await request.formData();
  return Object.fromEntries(form.entries());
}

async function contact(request, db) {
  const data = await parseContact(request);
  if (!data) return json({ error: "بيانات الطلب غير صالحة" }, 400);
  if (String(data["bot-field"] || "").trim()) return json({ ok: true });

  const name = String(data.name || "").trim();
  const email = String(data.email || "").trim().toLowerCase();
  const topic = String(data.topic || "").trim();
  const message = String(data.message || "").trim();
  if (name.length < 2 || name.length > 100 || !validEmail(email)
      || !allowedTopics.has(topic) || message.length < 10 || message.length > 3000) {
    return json({ error: "يرجى مراجعة بيانات نموذج التواصل" }, 400);
  }

  await db.prepare(`
    INSERT INTO contact_messages (name, email, topic, message)
    VALUES (?1, ?2, ?3, ?4)
  `).bind(name, email, topic, message).run();
  return json({ ok: true }, 201);
}

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();
  const db = env.DB;

  if (path === "/api/health" && method === "GET") return json({ ok: true });

  if (path === "/api/books" && method === "GET") {
    return json(books.map(({ chapters, ...book }) => ({ ...book, chapter_count: chapters.length })));
  }

  const bookMatch = path.match(/^\/api\/books\/([a-z0-9-]+)$/);
  if (bookMatch && method === "GET") {
    const book = books.find(item => item.id === bookMatch[1]);
    return book ? json(book) : json({ error: "الكتاب غير موجود" }, 404);
  }

  if (path.startsWith("/api/") && method !== "GET" && !sameOrigin(request)) {
    return json({ error: "الطلب غير مسموح" }, 403);
  }

  if (path === "/api/contact" && method === "POST") return contact(request, db);

  if (path === "/api/auth/me" && method === "GET") {
    const user = await signedInUser(request, db);
    return user
      ? json({ authenticated: true, id: user.id, name: user.name, email: user.email })
      : json({ authenticated: false });
  }

  if (path === "/api/auth/register" && method === "POST") {
    const data = await readJson(request);
    if (!data) return json({ error: "بيانات الطلب غير صالحة" }, 400);
    const name = String(data.name || "").trim();
    const email = String(data.email || "").trim().toLowerCase();
    const password = String(data.password || "");
    if (name.length < 2 || name.length > 100) return json({ error: "الاسم مطلوب" }, 400);
    if (!validEmail(email)) return json({ error: "البريد الإلكتروني غير صالح" }, 400);
    if (password.length < 8 || password.length > 128) {
      return json({ error: "كلمة المرور يجب أن تكون بين 8 و128 حرفًا" }, 400);
    }
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
      return json({ error: "تأكيد البريد يحتاج إعداد خدمة البريد في لوحة Cloudflare." }, 503);
    }

    let result;
    try {
      result = await db.prepare(`
        INSERT INTO users (name, email, password_hash, email_verified)
        VALUES (?1, ?2, ?3, 0)
      `).bind(name, email, await hashPassword(password)).run();
    } catch (error) {
      if (String(error?.message || "").includes("UNIQUE")) {
        return json({ error: "هذا البريد مسجل بالفعل. إذا لم تصلك رسالة التأكيد، استخدمي إعادة الإرسال." }, 409);
      }
      throw error;
    }
    const user = { id: result.meta.last_row_id, name, email };
    try {
      await sendVerificationEmail(request, user, env, db);
    } catch (error) {
      console.error("Verification email could not be sent", error);
      return json({ error: "تم إنشاء الحساب، لكن تعذر إرسال رسالة التأكيد. تحققي من إعداد البريد ثم أعيدي الإرسال." }, 503);
    }
    return json({ ok: true, verification_required: true }, 201);
  }

  if (path === "/api/auth/resend-verification" && method === "POST") {
    const data = await readJson(request);
    const email = String(data?.email || "").trim().toLowerCase();
    if (!validEmail(email)) return json({ error: "اكتبي بريدًا إلكترونيًا صالحًا" }, 400);
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
      return json({ error: "تأكيد البريد يحتاج إعداد خدمة البريد في لوحة Cloudflare." }, 503);
    }
    const user = await db.prepare(`
      SELECT id, name, email FROM users
      WHERE email = ?1 AND email_verified = 0
      LIMIT 1
    `).bind(email).first();
    if (!user) return json({ ok: true });
    const recent = await db.prepare(`
      SELECT user_id FROM email_verifications
      WHERE user_id = ?1 AND julianday(last_sent_at) > julianday('now', '-60 seconds')
      LIMIT 1
    `).bind(user.id).first();
    if (recent) return json({ error: "انتظري دقيقة قبل طلب رسالة أخرى." }, 429);
    try {
      await sendVerificationEmail(request, user, env, db);
    } catch (error) {
      console.error("Verification email could not be resent", error);
      return json({ error: "تعذر إرسال رسالة التأكيد حاليًا." }, 503);
    }
    return json({ ok: true });
  }

  if (path === "/api/auth/verify" && method === "GET") {
    const token = url.searchParams.get("token") || "";
    const verification = await db.prepare(`
      SELECT users.id, users.name
      FROM email_verifications
      JOIN users ON users.id = email_verifications.user_id
      WHERE email_verifications.token_hash = ?1
        AND julianday(email_verifications.expires_at) > julianday('now')
      LIMIT 1
    `).bind(await sha256(token)).first();
    if (!verification) {
      return Response.redirect(new URL("/login?verification=expired", url), 303);
    }
    await db.prepare("UPDATE users SET email_verified = 1 WHERE id = ?1").bind(verification.id).run();
    await db.prepare("DELETE FROM email_verifications WHERE user_id = ?1").bind(verification.id).run();
    const cookie = await createSession(verification.id, request, db);
    return new Response(null, {
      status: 303,
      headers: {
        Location: new URL("/login?verified=1", url).toString(),
        "Set-Cookie": cookie
      }
    });
  }

  if (path === "/api/auth/login" && method === "POST") {
    const data = await readJson(request);
    if (!data) return json({ error: "بيانات الطلب غير صالحة" }, 400);
    const email = String(data.email || "").trim().toLowerCase();
    const password = String(data.password || "");
    if (password.length > 128) {
      return json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" }, 401);
    }
    const user = await db.prepare(`
      SELECT id, name, email, password_hash, email_verified
      FROM users WHERE email = ?1 LIMIT 1
    `).bind(email).first();
    if (!user || !(await passwordMatches(password, user.password_hash))) {
      return json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" }, 401);
    }
    if (!user.email_verified) {
      return json({ error: "أكّدي بريدك الإلكتروني أولًا، أو أعيدي إرسال رابط التأكيد.", code: "EMAIL_NOT_VERIFIED" }, 403);
    }
    const cookie = await createSession(user.id, request, db);
    return json({ ok: true, name: user.name }, 200, { "Set-Cookie": cookie });
  }

  if (path === "/api/auth/logout" && method === "POST") {
    const token = cookieValue(request);
    if (token) {
      await db.prepare("DELETE FROM reader_sessions WHERE token_hash = ?1")
        .bind(await sha256(token)).run();
    }
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(request, "", 0) });
  }

  if (path === "/api/preferences" && method === "GET") {
    const user = await signedInUser(request, db);
    if (!user) return json({ favorites: [], progress: {} });
    const [favoriteRows, progressRows] = await Promise.all([
      db.prepare("SELECT book_id FROM favorites WHERE reader_id = ?1").bind(user.id).all(),
      db.prepare("SELECT book_id, chapter_index FROM reading_progress WHERE reader_id = ?1").bind(user.id).all()
    ]);
    return json({
      favorites: favoriteRows.results.map(row => row.book_id),
      progress: Object.fromEntries(progressRows.results.map(row => [row.book_id, Number(row.chapter_index)]))
    });
  }

  if (path === "/api/favorites" && method === "POST") {
    const user = await signedInUser(request, db);
    if (!user) return json({ error: "سجّلي الدخول لحفظ كتبك المفضلة" }, 401);
    const data = await readJson(request);
    const book = books.find(item => item.id === data?.book_id);
    if (!book) return json({ error: "الكتاب غير موجود" }, 404);
    if (data.favorite === true) {
      await db.prepare(`
        INSERT INTO favorites (reader_id, book_id)
        VALUES (?1, ?2)
        ON CONFLICT (reader_id, book_id) DO NOTHING
      `).bind(user.id, book.id).run();
    } else {
      await db.prepare("DELETE FROM favorites WHERE reader_id = ?1 AND book_id = ?2")
        .bind(user.id, book.id).run();
    }
    return json({ ok: true });
  }

  if (path === "/api/progress" && method === "POST") {
    const user = await signedInUser(request, db);
    if (!user) return json({ error: "سجّلي الدخول لحفظ تقدم القراءة" }, 401);
    const data = await readJson(request);
    const book = books.find(item => item.id === data?.book_id);
    const chapterIndex = data?.chapter_index;
    if (!book || !Number.isInteger(chapterIndex) || chapterIndex < 0 || chapterIndex >= book.chapters.length) {
      return json({ error: "بيانات تقدم القراءة غير صالحة" }, 400);
    }
    await db.prepare(`
      INSERT INTO reading_progress (reader_id, book_id, chapter_index)
      VALUES (?1, ?2, ?3)
      ON CONFLICT (reader_id, book_id)
      DO UPDATE SET chapter_index = excluded.chapter_index, updated_at = CURRENT_TIMESTAMP
    `).bind(user.id, book.id, chapterIndex).run();
    return json({ ok: true });
  }

  return json({ error: "المسار غير موجود" }, 404);
}

export async function onRequest({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة بالمشروع بعد." }, 503);
  try {
    return await route(request, env);
  } catch (error) {
    console.error("Rafouf API error", error);
    return json({ error: "حدث خطأ في الخادم، حاولي مرة أخرى" }, 500);
  }
}
