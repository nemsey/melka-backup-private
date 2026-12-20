/**
 * DIR-MKT-PUBLIC-004 — فاز ۴ج: کشف معنای وضعیت ۴ (نامزد M3)
 * یک صفحهٔ جزئیات آگهی وضعیت-۴ را از مسیر رله می‌گیرد و برچسب وضعیت
 * فارسی سایت (مثل «فروخته شد») را صادقانه استخراج می‌کند.
 */
import { writeFileSync } from "fs";
import { mktFetch } from "../../src/lib/integrations/melketun/mkt-relay-transport";
import { extractInertiaProps } from "../../src/lib/integrations/melketun/mkt-connector";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function main() {
  // ME7492 · siteId 2978 · وضعیت ۴ (از m3-candidates)
  const url = "https://melketun.com/advert/2978/%D8%A2%D9%BE%D8%A7%D8%B1%D8%AA%D9%85%D8%A7%D9%86-115%D9%85%D8%AA%D8%B1-%D9%85%DB%8C%D8%B1%D8%AF%D8%A7%D9%85%D8%A7%D8%AF-%D8%AF%D8%B1-%D9%85%DB%8C%D8%B1%D8%AF%D8%A7%D9%85%D8%A7%D8%AF-";
  const t0 = Date.now();
  const res = await mktFetch(url, { headers: { Accept: "text/html", "User-Agent": UA }, timeoutMs: 90_000, redirect: "follow" });
  console.log(`status=${res.status} bytes=${res.text.length} dur=${Date.now() - t0}ms`);
  if (res.status !== 200) { console.log("خطا در دریافت جزئیات"); process.exit(1); }
  writeFileSync("download/mkt-public-004/status4-detail.html", res.text);

  // جستجوی برچسب وضعیت در HTML خام
  const patterns = ["فروخته", "فروش", "وضعیت", "status", "غیرفعال", "تخفیف", "مهلت", "منقضی", "حذف"];
  for (const p of patterns) {
    const idx = res.text.indexOf(p);
    if (idx >= 0) {
      const ctx = res.text.slice(Math.max(0, idx - 80), idx + 120).replace(/\n/g, " ");
      console.log(`«${p}» @${idx}: …${ctx}…`);
      console.log("---");
    }
  }
  const props = extractInertiaProps(res.text);
  if (props) {
    console.log("props keys:", Object.keys(props));
    const s = JSON.stringify(props);
    for (const m of s.matchAll(/"(?:status|state|label)[^"]*"\s*:\s*(?:"[^"]*فروش[^"]*"|\d+)/g)) {
      console.log("MATCH:", m[0].slice(0, 120));
    }
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
