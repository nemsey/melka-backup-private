/**
 * DIR-MKT-PUBLIC-004 — فاز ۰ب: کالبدشکافی عمیق صفحهٔ فهرست عمومی
 * ---------------------------------------------------------------------------
 * فقط یک فراخوانی (اقتصاد رله — هر RTT ۲۵–۱۱۰ث) و ذخیرهٔ کامل props برای
 * تحلیل آفلاین: ساختار data (M1) و propertyRequests (M2 کشفی).
 */
import { writeFileSync } from "fs";
import { mktFetch } from "../../src/lib/integrations/melketun/mkt-relay-transport";
import { extractInertiaProps } from "../../src/lib/integrations/melketun/mkt-connector";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function main() {
  const url = "https://melketun.com/adverts/Tabriz?page=1";
  const t0 = Date.now();
  const res = await mktFetch(url, { headers: { Accept: "text/html", "User-Agent": UA } });
  console.log(`status=${res.status} via=${res.via} bytes=${res.text.length} dur=${Date.now() - t0}ms`);
  const props = extractInertiaProps(res.text);
  if (!props) { console.error("props نیافت"); process.exit(1); }
  writeFileSync("download/mkt-public-004/page1-props.json", JSON.stringify(props, null, 1));

  // ساختار data
  const data = (props as Record<string, unknown>).data;
  if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    console.log("data keys:", Object.keys(d).slice(0, 20));
    const inner = d.data as unknown;
    if (Array.isArray(inner)) {
      console.log("data.data: آرایه · طول:", inner.length);
      if (inner[0]) {
        console.log("ردیف اول — کلیدها:", Object.keys(inner[0] as object).join(", "));
        console.log("ردیف اول (۵۰۰ حرف):", JSON.stringify(inner[0]).slice(0, 500));
      }
      // صفحه‌بندی لاراول؟
      for (const k of Object.keys(d)) {
        if (k !== "data") console.log(`data.${k} =`, JSON.stringify(d[k]).slice(0, 200));
      }
    }
  }
  // ساختار propertyRequests (M2 کشفی!)
  const pr = (props as Record<string, unknown>).propertyRequests;
  if (pr != null) {
    console.log("\n=== propertyRequests ===");
    if (Array.isArray(pr)) {
      console.log("آرایه · طول:", pr.length);
      if (pr[0]) console.log("ردیف اول:", JSON.stringify(pr[0]).slice(0, 600));
    } else if (typeof pr === "object") {
      const p = pr as Record<string, unknown>;
      console.log("کلیدها:", Object.keys(p).join(", "));
      for (const [k, v] of Object.entries(p)) {
        if (Array.isArray(v)) {
          console.log(`${k}: آرایه · طول ${v.length}`, v[0] ? "نمونه: " + JSON.stringify(v[0]).slice(0, 500) : "");
        } else {
          console.log(`${k} =`, JSON.stringify(v).slice(0, 150));
        }
      }
    }
  } else {
    console.log("\npropertyRequests: ندارد (null)");
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
