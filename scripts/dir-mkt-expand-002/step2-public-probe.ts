/**
 * DIR-MKT-EXPAND-002 · گام دوم — پروب عمومی کلانشهر/رویال‌ملک:
 * public/estate/search (بی‌هویت) + public/advisor — کدام فیلدهای تماس؟
 * (هدف: استخراج M1/M2 با هر ظرفیتی که منبع می‌دهد — صادقانه، بدون جعل)
 */
interface ProbeOut {
  system: string;
  base: string;
  searchStatus: number;
  searchRows: number;
  rowKeys: string[];
  contactFields: Record<string, unknown>;
  sampleRow: Record<string, unknown> | null;
  advisorStatus: number;
  advisorSample: Record<string, unknown> | null;
}

async function probe(base: string, system: string): Promise<ProbeOut> {
  const out: ProbeOut = {
    system, base, searchStatus: 0, searchRows: 0, rowKeys: [], contactFields: {}, sampleRow: null, advisorStatus: 0, advisorSample: null,
  };
  // ۱) public/estate/search
  const r1 = await fetch(`${base}/api/v1/public/estate/search?page=1&limit=3`, { headers: { Accept: "application/json" }, cache: "no-store" }).catch(() => null);
  if (r1) {
    out.searchStatus = r1.status;
    if (r1.status === 200) {
      const b = (await r1.json().catch(() => ({}))) as Record<string, unknown>;
      let rows: Array<Record<string, unknown>> = [];
      if (Array.isArray(b.data)) rows = b.data as Array<Record<string, unknown>>;
      else if (b.data && typeof b.data === "object") {
        const d = b.data as Record<string, unknown>;
        for (const v of Object.values(d)) {
          if (Array.isArray(v) && v.length > 0 && typeof v[0] === "object") { rows = v as Array<Record<string, unknown>>; break; }
        }
      } else if (Array.isArray(b.items)) rows = b.items as Array<Record<string, unknown>>;
      out.searchRows = rows.length;
      if (rows.length > 0) {
        out.sampleRow = rows[0];
        out.rowKeys = Object.keys(rows[0]);
        // فیلدهای تماس در ردیف کامل (تودرتوها هم)
        const walk = (obj: unknown, prefix: string) => {
          if (!obj || typeof obj !== "object") return;
          for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
            if (/phone|mobile|contact|owner|advis|agent|realtor|consult/i.test(k)) {
              out.contactFields[`${prefix}${k}`] = typeof v === "object" ? JSON.stringify(v).slice(0, 120) : v;
            }
            if (v && typeof v === "object") walk(v, `${prefix}${k}.`);
          }
        };
        walk(rows[0], "");
      }
    }
  }
  // ۲) public/advisor
  const r2 = await fetch(`${base}/api/v1/public/advisor?page=1&limit=3`, { headers: { Accept: "application/json" }, cache: "no-store" }).catch(() => null);
  if (r2) {
    out.advisorStatus = r2.status;
    if (r2.status === 200) {
      const b = (await r2.json().catch(() => ({}))) as Record<string, unknown>;
      let rows: Array<Record<string, unknown>> = [];
      if (Array.isArray(b.data)) rows = b.data as Array<Record<string, unknown>>;
      else if (b.data && typeof b.data === "object") {
        const d = b.data as Record<string, unknown>;
        for (const v of Object.values(d)) {
          if (Array.isArray(v) && v.length > 0 && typeof v[0] === "object") { rows = v as Array<Record<string, unknown>>; break; }
        }
      }
      if (rows.length > 0) out.advisorSample = rows[0];
    }
  }
  return out;
}

const results: ProbeOut[] = [];
for (const [base, sys] of [["https://api.kalanshahr.com", "kalanshahr"], ["https://api.royalmelk.com", "royalmelk"]] as const) {
  const r = await probe(base, sys);
  results.push(r);
  console.log(`\n=== ${sys} ===`);
  console.log(`search → HTTP ${r.searchStatus} rows=${r.searchRows}`);
  console.log(`  rowKeys: ${r.rowKeys.slice(0, 22).join(", ")}`);
  console.log(`  contact-ish:`, JSON.stringify(r.contactFields).slice(0, 400));
  console.log(`advisor → HTTP ${r.advisorStatus}`);
  if (r.advisorSample) console.log(`  advisorSample keys: ${Object.keys(r.advisorSample).join(", ")}`);
}
const { writeFileSync } = await import("node:fs");
writeFileSync("/home/z/my-project/scripts/dir-mkt-expand-002/step2-public-probe.json", JSON.stringify(results, null, 2), "utf8");
console.log("\nsaved → scripts/dir-mkt-expand-002/step2-public-probe.json");
