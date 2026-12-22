/**
 * mkt-bridge — DIR-MKT-LIVE-EXTRACTION (R3) · پل موقت Cloudflare Workers
 * ---------------------------------------------------------------------------
 * هدف: عبور از انسداد TLS/IP خروجی کانتینر ملکا به ملکتون (قلمرو ملکا — قانون ۲۱/۲۲).
 * معماری: عین melka-proxy (PN-030 · مصوب شورای ۰۳۵) با قیدهای امنیتی همان‌جا:
 *   ۱) Whitelist میزبان — فقط melketun.app و melketun.com؛ هیچ مقصد دیگری عبور نمی‌شود.
 *   ۲) صفر لاگ محتوا — هیچ بدنه/کوکی/توکنی ذخیره نمی‌شود؛ فقط شمارنده درون‌حافظه.
 *   ۳) عبور کوکی/هدر در هر دو جهت (لازم برای session adapter ملکتون).
 * قالب URL: /p/<full-target-url>
 *   مثال: /p/https://melketun.com/adverts/Tabriz?page=1
 * محدودسازی نرخ (قانون ۱۳ — Stealth): حداقل ۱۲۰۰ms بین درخواست‌های خروجی per-IP.
 */

const ALLOWED_HOSTS = new Set(["melketun.app", "melketun.com"]);

const stats = { total: 0, rejectedHost: 0, rejectedRate: 0, upstream: 0 };

const lastHit = new Map();

const FORWARD_REQ_HEADERS = [
  "cookie", "content-type", "accept", "accept-language",
  "user-agent", "x-inertia", "x-requested-with", "x-xsrf-token",
  "referer", "origin",
];

const FORWARD_RESP_HEADERS = [
  "content-type", "location", "x-inertia", "x-xsrf-token",
  "cache-control", "content-encoding", "content-length",
];

export default {
  async fetch(request) {
    stats.total++;
    const url = new URL(request.url);

    if (url.pathname === "/__health") {
      return new Response(JSON.stringify({ ok: true, stats }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }

    if (!url.pathname.startsWith("/p/")) {
      return new Response("mkt-bridge: use /p/<full-url>", { status: 400 });
    }

    // بازسازی URL هدف از path + search
    const target = url.pathname.slice(3) + url.search;
    let t;
    try {
      t = new URL(target);
    } catch {
      return new Response("bad target url", { status: 400 });
    }
    if (t.protocol !== "https:" || !ALLOWED_HOSTS.has(t.hostname)) {
      stats.rejectedHost++;
      return new Response("forbidden host (whitelist: melketun.app, melketun.com)", { status: 403 });
    }

    // قانون ۱۳ — حداقل ۱۲۰۰ms بین درخواست‌های خروجی از هر IP (stealth)
    const clientKey = request.headers.get("cf-connecting-ip") ?? "local";
    const now = Date.now();
    const prev = lastHit.get(clientKey) ?? 0;
    if (now - prev < 1200) {
      stats.rejectedRate++;
      return new Response(JSON.stringify({ ok: false, retryAfterMs: 1200 - (now - prev) }), {
        status: 429,
        headers: { "content-type": "application/json", "retry-after": "2" },
      });
    }
    lastHit.set(clientKey, now);
    if (lastHit.size > 5000) lastHit.clear();

    // هدرهای عبوری
    const h = new Headers();
    for (const name of FORWARD_REQ_HEADERS) {
      const v = request.headers.get(name);
      if (v) h.set(name, v);
    }
    if (!h.has("user-agent")) {
      h.set("user-agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
    }

    let body;
    if (request.method !== "GET" && request.method !== "HEAD") {
      body = await request.arrayBuffer();
    }

    let resp;
    try {
      resp = await fetch(t.toString(), {
        method: request.method,
        headers: h,
        body,
        redirect: "manual",
      });
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, error: String(e && e.message ? e.message : e) }), {
        status: 502,
        headers: { "content-type": "application/json" },
      });
    }
    stats.upstream++;

    const out = new Headers();
    for (const name of FORWARD_RESP_HEADERS) {
      const v = resp.headers.get(name);
      if (v) out.set(name, v);
    }
    // set-cookie کامل (آرایه‌ای — session adapter به آن وابسته است)
    const setCookies = resp.headers.getSetCookie ? resp.headers.getSetCookie() : [];
    if (setCookies.length) {
      out.set("x-bridge-set-cookie-count", String(setCookies.length));
      out.set("x-bridge-set-cookie", setCookies.map((c) => c.split(";")[0]).join("\n"));
    }
    out.set("x-bridge-status", String(resp.status));
    out.set("access-control-allow-origin", "*");

    return new Response(resp.body, { status: resp.status, headers: out });
  },
};
