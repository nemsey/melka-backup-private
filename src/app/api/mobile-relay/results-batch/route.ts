/**
 * POST /api/mobile-relay/results-batch — DIR-RELAY-WEBSOCKET-001 (فاز ۳ · P0)
 * ---------------------------------------------------------------------------
 * اندپوینت بسته‌ای نتایج رله — «رله به‌جای ارسال هر پاسخ در یک HTTP جدا،
 * آن‌ها را در بسته‌های ۲۰تایی جمع می‌کند و یک‌جا می‌فرستد» (عین متن دستور):
 *
 *   · احراز HMAC سه‌هدری (همان قرارداد poll/result — مسیر این روت)
 *   · بدنه: آرایهٔ نتایج [{id, httpStatus, contentType, bodyB64, error?, setCookieB64?}, …]
 *   · فاز ۲ — فشرده‌سازی سیم: Content-Encoding: br (Brotli · ترجیح نسل U) یا
 *     gzip (نسل‌های قبل) یا هویت خام — امضا همیشه روی «همان بایت‌های سیم».
 *   · ACK ردیفی (نسل Q): حکم هر نتیجه در .results[] — بازپخش فقط ردیف‌های
 *     بی‌حکم را نگه می‌دارد (عین قرارداد /result · سازگاری کامل).
 *   · قانون ۲۰: هر بسته در AuditLog با قالب endpoint:status:row_count:duration_ms.
 *   · فاز ۵ — آمار کش گوشی از هدر X-Melka-Cache-Stats: hit=N,miss=M (فقط
 *     شمارنده · صفر محتوا) → AuditLog relay:cache:hit/miss (تجمیع‌شده در گیت‌وی).
 *
 * قانون «صفر لاگ محتوا»: بدنهٔ پاسخ فقط در صف ذخیره می‌شود؛ هیچ لاگی از
 * محتوای آن تهیه نمی‌شود.
 */

import { NextRequest } from "next/server";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { verifyRelayRequestAuth, completeRelayRequest, RELAY_MAX_RESULT_BYTES } from "@/lib/melk-api/relay";
import { audit } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface ResultPayload {
  id?: string;
  httpStatus?: number;
  contentType?: string | null;
  bodyB64?: string | null;
  error?: string | null;
  /** DIR-MKT-LIVE-EXTRACTION — خطوط خام Set-Cookie پاسخ (base64 · نشست ملکتون) */
  setCookieB64?: string | null;
}

/** فاز ۵ — خوانش شمارنده‌های کش از هدر (فقط اعداد؛ هرگز محتوا) */
function parseCacheStatsHeader(raw: string | null): { hit: number; miss: number } {
  if (!raw) return { hit: 0, miss: 0 };
  let hit = 0;
  let miss = 0;
  for (const part of raw.split(",")) {
    const m = /^\s*(hit|miss)\s*=\s*(\d+)\s*$/i.exec(part);
    if (!m) continue;
    if (m[1].toLowerCase() === "hit") hit = Number(m[2]);
    else miss = Number(m[2]);
  }
  return { hit: Math.min(hit, 1_000_000), miss: Math.min(miss, 1_000_000) };
}

export async function POST(request: NextRequest) {
  const t0 = Date.now();
  // فاز ۲ — بایت خام سیم: بدنهٔ brotli/gzip باینری است؛ امضا روی همان بایت‌ها
  const rawBytes = Buffer.from(await request.arrayBuffer());

  const auth = await verifyRelayRequestAuth("POST", "/api/mobile-relay/results-batch", rawBytes, request.headers);
  if (!auth.ok) {
    return Response.json(
      { ok: false, error: auth.error, missing: auth.missing, serverTime: auth.serverTime ?? Date.now() },
      { status: auth.status, headers: { "cache-control": "no-store" } }
    );
  }

  // فاز ۲ — بازکردن بدنهٔ فشرده (br ترجیح نسل U · gzip نسل‌های قبل · خام)
  let bodyText: string;
  const enc = (request.headers.get("content-encoding") ?? "").trim().toLowerCase();
  if (enc === "br") {
    try {
      bodyText = brotliDecompressSync(rawBytes).toString("utf8");
    } catch {
      return Response.json({ ok: false, error: "invalid brotli body" }, { status: 400 });
    }
  } else if (enc === "gzip") {
    try {
      bodyText = gunzipSync(rawBytes).toString("utf8");
    } catch {
      return Response.json({ ok: false, error: "invalid gzip body" }, { status: 400 });
    }
  } else if (enc === "" || enc === "identity") {
    bodyText = rawBytes.toString("utf8");
  } else {
    return Response.json({ ok: false, error: "unsupported content-encoding" }, { status: 415 });
  }

  let list: ResultPayload[];
  try {
    const parsed = JSON.parse(bodyText) as ResultPayload | ResultPayload[];
    // فاز ۳ — این روت فقط آرایه می‌پذیرد (تک‌آیتمی = آرایهٔ یک‌عنصری از سمت رله)
    list = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return Response.json({ ok: false, error: "invalid json" }, { status: 400 });
  }
  if (list.length === 0) {
    return Response.json({ ok: false, error: "empty results" }, { status: 400 });
  }
  if (!list.every((r) => typeof r?.id === "string" && r.id.length > 0)) {
    return Response.json({ ok: false, error: "missing id" }, { status: 400 });
  }

  const results: Array<{ id: string; ok: boolean; status: number; error?: string }> = [];
  let anyOk = false;
  for (let i = 0; i < list.length; i++) {
    const one = list[i];
    const id = one.id as string;
    let body: string | null = null;
    if (typeof one?.bodyB64 === "string" && one.bodyB64.length > 0) {
      if (one.bodyB64.length > (RELAY_MAX_RESULT_BYTES * 4) / 3) {
        // پاسخ بیش از حد بزرگ — به‌عنوان خطا ثبت می‌شود تا صفحه‌بندی بالادست کوچک‌تر شود
        const r = await completeRelayRequest({
          id,
          deviceId: auth.device!.deviceId,
          error: `response too large (>${Math.round(RELAY_MAX_RESULT_BYTES / 1024 / 1024)}MB)`,
        });
        results.push({ id, ok: r.ok, status: r.status, error: r.ok ? undefined : r.error });
        if (r.ok) anyOk = true;
        continue;
      }
      try {
        body = Buffer.from(one.bodyB64, "base64").toString("utf8");
      } catch {
        results.push({ id, ok: false, status: 400, error: "invalid base64" });
        continue;
      }
    }
    const r = await completeRelayRequest({
      id,
      deviceId: auth.device!.deviceId,
      httpStatus: typeof one?.httpStatus === "number" ? one.httpStatus : undefined,
      contentType: one?.contentType ?? null,
      body,
      error: one?.error ?? null,
      setCookieB64: typeof one?.setCookieB64 === "string" && one.setCookieB64.length > 0 ? one.setCookieB64 : null,
    });
    results.push({ id, ok: r.ok, status: r.status, error: r.ok ? undefined : r.error });
    if (r.ok) anyOk = true;
  }

  const durationMs = Date.now() - t0;
  const accepted = results.filter((r) => r.ok).length;

  // قانون ۲۰ — زنجیرهٔ شواهد بسته‌ای: endpoint:status:row_count:duration_ms
  void audit(
    "RELAY_RESULTS_BATCH",
    `relay:${auth.device!.deviceId}`,
    `/api/mobile-relay/results-batch:${anyOk ? 200 : 400}:${list.length}:${durationMs}ms${enc ? ` · enc=${enc}` : ""}`
  ).catch(() => undefined);

  // فاز ۵ — شمارنده‌های کش گوشین (فقط اعداد · AuditLog relay:cache:hit/miss)
  const cacheStats = parseCacheStatsHeader(request.headers.get("x-melka-cache-stats"));
  if (cacheStats.hit > 0) {
    void audit("RELAY_WEBSOCKET", `relay:${auth.device!.deviceId}`, `relay:cache:hit:${cacheStats.hit}`).catch(() => undefined);
  }
  if (cacheStats.miss > 0) {
    void audit("RELAY_WEBSOCKET", `relay:${auth.device!.deviceId}`, `relay:cache:miss:${cacheStats.miss}`).catch(() => undefined);
  }

  // ACK ردیفی — بازپخش فقط ردیف‌های بدون حکم را نگه می‌دارد (عین /result)
  return Response.json(
    { ok: anyOk, accepted, total: list.length, results, enc: enc || "identity", ms: durationMs },
    { status: anyOk ? 200 : (results[0]?.status ?? 400), headers: { "cache-control": "no-store" } }
  );
}
