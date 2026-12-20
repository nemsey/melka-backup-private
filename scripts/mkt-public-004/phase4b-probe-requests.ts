/**
 * DIR-MKT-PUBLIC-004 — فاز ۴ب: کاوش کاتالوگ عمومی درخواست‌ها (M2)
 * کشف ziggy: getPropertyRequests/{page?} — فهرست کامل درخواست‌های عمومی
 */
import { writeFileSync } from "fs";
import { mktFetch } from "../../src/lib/integrations/melketun/mkt-relay-transport";
import { extractInertiaProps } from "../../src/lib/integrations/melketun/mkt-connector";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function main() {
  const url = "https://melketun.com/getPropertyRequests/1";
  const t0 = Date.now();
  const res = await mktFetch(url, { headers: { Accept: "text/html", "User-Agent": UA }, timeoutMs: 90_000 });
  console.log(`status=${res.status} via=${res.via} bytes=${res.text.length} dur=${Date.now() - t0}ms`);
  if (res.status !== 200) { console.log("body head:", res.text.slice(0, 200)); process.exit(1); }
  const props = extractInertiaProps(res.text);
  if (!props) { console.error("props نیافت"); process.exit(1); }
  writeFileSync("download/mkt-public-004/getPropertyRequests-1-props.json", JSON.stringify(props, null, 1));
  // ساختار را کاوش کن
  const pr = (props as Record<string, unknown>).propertyRequests as Record<string, unknown> | undefined;
  const data = (props as Record<string, unknown>).data as Record<string, unknown> | undefined;
  console.log("props keys:", Object.keys(props));
  for (const [bucketName, bucket] of [["propertyRequests", pr], ["data", data]] as Array<[string, Record<string, unknown> | undefined]>) {
    if (!bucket) continue;
    const rows = bucket.data;
    const meta = bucket.meta as Record<string, unknown> | undefined;
    if (Array.isArray(rows)) {
      console.log(`\n=== ${bucketName}: ${rows.length} ردیف ===`);
      if (meta) console.log("meta:", { current: meta.current_page, last: meta.last_page, total: meta.total, from: meta.from, to: meta.to });
      if (rows[0]) {
        const o = ((rows[0] as Record<string, unknown>).owner ?? {}) as Record<string, unknown>;
        console.log("row0:", { id: rows[0].id, code: rows[0].code, name: rows[0].name, ownerName: o.name, ownerMobile: o.mobile, minB: rows[0].min_budget, maxB: rows[0].max_budget });
        console.log("row0 keys:", Object.keys(rows[0] as object).join(", "));
      }
    }
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
