// PN-083 — راستی‌آزمایی سریع compressedJson: سه مسیر (identity / gzip / br) + استریم بزرگ
import { compressedJson } from "@/lib/http/compressed-json";

import { gunzipSync, brotliDecompressSync } from "node:zlib";

async function readAll(res: Response): Promise<{ text: string; enc: string | null; source: string | null }> {
  // bun در Response دست‌ساز به content-encoding رسیدگی نمی‌کند — بازگشایی دستی
  const buf = Buffer.from(await res.arrayBuffer());
  const enc = res.headers.get("content-encoding");
  const out = enc === "gzip" ? gunzipSync(buf) : enc === "br" ? brotliDecompressSync(buf) : buf;
  return { text: out.toString("utf8"), enc, source: res.headers.get("x-content-encoding-source") };
}

async function main() {
  // ۱) بدون accept-encoding → عین Response.json
  const small = { ok: true, rows: [{ a: 1 }] };
  const r1 = await readAll(await compressedJson(small, null));
  console.log("identity:", r1.enc, "·", r1.text.slice(0, 30));

  // ۲) بدنهٔ کوچک با gzip → identity (زیر آستانه ۶۴KB)
  const r2 = await readAll(await compressedJson(small, "gzip"));
  console.log("small-gzip:", r2.enc, "(expected null — زیر آستانه)");

  // ۳) بدنهٔ بزرگ با gzip → gzip بافری
  const bigRows = Array.from({ length: 300 }, (_, i) => ({ id: i, name: "x".repeat(200) }));
  const r3 = await readAll(await compressedJson({ ok: true, rows: bigRows }, "gzip"));
  const parsed3 = JSON.parse(r3.text);
  console.log("buffer-gzip:", r3.enc, r3.source, "· rows:", parsed3.rows.length, "· identical:", JSON.stringify(parsed3) === JSON.stringify({ ok: true, rows: bigRows }));

  // ۴) بدنهٔ بزرگ با br → brotli بافری + همان محتوا
  const r4 = await readAll(await compressedJson({ ok: true, rows: bigRows }, "gzip, deflate, br"));
  const parsed4 = JSON.parse(r4.text);
  console.log("buffer-br:", r4.enc, r4.source, "· rows:", parsed4.rows.length, "· identical:", JSON.stringify(parsed4) === JSON.stringify({ ok: true, rows: bigRows }));

  // ۵) بدنهٔ غول‌آسا → استریم (x-stream-chunked) — gzip و br
  const hugeRows = Array.from({ length: 6000 }, (_, i) => ({ id: i, name: "y".repeat(200) }));
  for (const enc of ["gzip", "gzip, deflate, br"]) {
    const res = await compressedJson({ ok: true, total: 6000, rows: hugeRows }, enc);
    const { text } = await readAll(res);
    const parsed = JSON.parse(text);
    const identical = JSON.stringify(parsed) === JSON.stringify({ ok: true, total: 6000, rows: hugeRows });
    console.log("stream:", res.headers.get("content-encoding"), res.headers.get("x-content-encoding-source"),
      "· rows:", parsed.rows.length, "· total:", parsed.total, "· identical:", identical,
      "· raw≈", (6000 * 210), "bytes");
  }
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
