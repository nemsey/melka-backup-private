/**
 * P6527 + PN-083 (بند ۳-۱/۳-۲) — پاسخ JSON فشرده و جریانی برای روت‌های سنگین
 * --------------------------------------------------------------------------
 * P6527 (ریشهٔ «لینک preview در موبایل کار نمی‌کرد»): کاتالوگ M1 بدون فشرده‌سازی
 * ۵٫۹MB و M2 ~۲٫۸MB بود؛ Caddy پلتفرم encode ندارد → پاسخ با gzip سرور برنامه.
 *
 * PN-083 بند ۳-۱ (فشرده‌سازی): پلکانی تطبیقی —
 *   · کلاینت با «br» → Brotli (کیفیت ۵ برای بدنه‌های میانی؛ q11 روی بدنه‌های کوچکِ
 *     به‌اندازهٔ آستانه — تجربه: q11 روی بدنه‌های چندمگابایتی چند ثانیه CPU می‌خورد)
 *   · کلاینت فقط gzip → gzip سطح ۶ (متعارف) / سطح ۱ (غول‌آسا — الگوی PN-082)
 *   · بدون accept-encoding → عین Response.json (سازگاری تست‌ها)
 *
 * PN-083 بند ۳-۲ (استریم): بدنه‌های غول‌آسا (فهرست کامل M2 ~۵۰MB) دیگر به‌صورت
 * «یک رشتهٔ ۵۰MB + بافر فشرده» در RAM نمی‌نشینند — ردیف‌های rows تکه‌تکه
 * سریالایز و از داخل جریان zlib به مرورگر فرستاده می‌شوند (حافظهٔ سرور ~ثابت).
 * خروجی از نظر بایت دقیقاً همان JSON.stringify کل است (JSON.stringify آرایه =
 * الحاق JSON.stringify اعضا با «,») — فقط ترتیب کلید «rows» به انتها می‌افتد
 * (هم‌ارزی معنایی کامل؛ مصرف‌کننده‌ها JSON.parse می‌کنند نه بایت‌مقایسه).
 */

import {
  createBrotliCompress,
  createGzip,
  gzip,
  brotliCompress,
  constants as zlibConstants,
} from "node:zlib";
import { promisify } from "node:util";
import { Readable } from "node:stream";

const gzipAsync = promisify(gzip);
const brotliAsync = promisify(brotliCompress);

/** حداقل اندازهٔ بدنه برای فشرده‌سازی (بایت) — پاسخ‌های کوچک ساده می‌مانند */
export const GZIP_MIN_BYTES = 64 * 1024;

/** آستانهٔ استریم (بایت) — بالاتر از این، سریالایز تکه‌ای می‌شود */
const STREAM_MIN_BYTES = 4 * 1024 * 1024;

/** آستانهٔ بدنهٔ غول‌آسا — سطح ۱ (الگوی PN-082) به‌جای سطح ۶ */
const GIANT_BYTES = 16 * 1024 * 1024;

function acceptsBr(acceptEncoding: string | null | undefined): boolean {
  return (acceptEncoding ?? "").toLowerCase().includes("br");
}
function acceptsGzip(acceptEncoding: string | null | undefined): boolean {
  return (acceptEncoding ?? "").toLowerCase().includes("gzip");
}

/** بافرهای JSON را تکه‌تکه تولید می‌کند — rows آرایهٔ بزرگ سرِ شیء و دُمش ثابت می‌مانند */
function* jsonChunkBuffers(payload: unknown): Generator<Buffer> {
  const obj = payload as { rows?: unknown[] } | null;
  if (!obj || typeof obj !== "object" || !Array.isArray(obj.rows) || obj.rows.length === 0) {
    yield Buffer.from(JSON.stringify(payload), "utf8");
    return;
  }
  const rows = obj.rows;
  const { rows: _rows, ...rest } = obj as Record<string, unknown>;
  const restStr = JSON.stringify(rest);
  const head = restStr === "{}" ? '{"rows":[' : `${restStr.slice(0, -1)},"rows":[`;
  yield Buffer.from(head, "utf8");
  const CHUNK = 400; // ردیف در هر تکه — ~۱MB بافر در هر گام
  for (let i = 0; i < rows.length; i += CHUNK) {
    const slice = rows.slice(i, i + CHUNK);
    yield Buffer.from(
      slice.map((r) => JSON.stringify(r)).join(",") + (i + CHUNK < rows.length ? "," : ""),
      "utf8",
    );
  }
  yield Buffer.from("]}", "utf8");
}

/** PN-083 بند ۳-۲ — پاسخ جریانی: سریالایز تکه‌ای × فشرده‌سازی جریانی (gzip/brotli) */
async function streamedCompressedJson(
  payload: unknown,
  encoding: "gzip" | "br",
): Promise<Response> {
  const level = 1; // غول‌آسا — سطح ۱ (سنجش PN-082: ~۳× سریع‌تر، چند درصد بزرگ‌تر)
  const zlibStream =
    encoding === "br"
      ? createBrotliCompress({ params: { [zlibConstants.BROTLI_PARAM_QUALITY]: level } })
      : createGzip({ level });
  const nodeSource = Readable.from(jsonChunkBuffers(payload));
  const webStream = Readable.toWeb(
    nodeSource.pipe(zlibStream),
  ) as unknown as ReadableStream<Uint8Array>;
  return new Response(webStream, {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-encoding": encoding,
      vary: "accept-encoding",
      "cache-control": "no-store, must-revalidate",
      "x-content-encoding-source": "app-stream",
      "x-stream-chunked": "pn083-3-2",
    },
  });
}

export async function compressedJson(
  payload: unknown,
  acceptEncoding: string | null | undefined,
): Promise<Response> {
  const wantsBr = acceptsBr(acceptEncoding);
  const wantsGzip = acceptsGzip(acceptEncoding);
  if (!wantsBr && !wantsGzip) return Response.json(payload);

  // برآورد اندازهٔ بدنه برای مسیریابی (سریالایز کامل را برای بزرگ‌ها انجام نمی‌دهیم)
  const obj = payload as { rows?: unknown[] } | null;
  const rowsLen = obj && Array.isArray(obj.rows) ? obj.rows.length : 0;
  const approxBytes =
    rowsLen > 2_000
      ? rowsLen * 1_100 // برآورد ~۱٫۱KB در هر ردیف کاتالوگ (شاهد سنجش M1/M2)
      : JSON.stringify(payload).length;

  // PN-083 بند ۳-۲ — بدنهٔ بزرگ: استریم (سطح ۱) بدون نشستن رشتهٔ کامل در RAM
  if (approxBytes >= STREAM_MIN_BYTES) {
    return await streamedCompressedJson(payload, wantsBr ? "br" : "gzip");
  }

  // مسیر بافر (بدنه‌های متعارف) — همان رفتار P6527/PN-082
  const body = JSON.stringify(payload);
  if (body.length < GZIP_MIN_BYTES) return Response.json(payload);

  // PN-083 بند ۳-۱ — Brotli وقتی کلاینت می‌پذیرد (کیفیت ۵: تعادل CPU/حجم؛
  // q11 فقط برای بدنه‌های کوچکِ به‌اندازهٔ آستانه منطقی است)
  if (wantsBr) {
    try {
      // q11 برای بدنه‌های کوچکِ به‌اندازهٔ آستانه (CPU منطقی) · q5 برای میانی‌ها
      const quality = body.length > 1024 * 1024 ? 5 : 11;
      const br = await brotliAsync(body, {
        params: { [zlibConstants.BROTLI_PARAM_QUALITY]: quality },
      });
      return new Response(new Uint8Array(br), {
        status: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "content-encoding": "br",
          vary: "accept-encoding",
          "cache-control": "no-store, must-revalidate",
          "x-content-encoding-source": "app",
        },
      });
    } catch {
      /* بهترین-تلاش — ادامه با gzip */
    }
  }

  // PN-082 — سطح فشرده‌سازی تطبیقی: غول‌آساها سطح ۱ (~۳× سریع‌تر)
  const level = body.length > GIANT_BYTES ? 1 : 6;
  const gz = await gzipAsync(body, { level });
  return new Response(new Uint8Array(gz), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-encoding": "gzip",
      vary: "accept-encoding",
      "cache-control": "no-store, must-revalidate",
      "x-content-encoding-source": "app",
    },
  });
}
