/**
 * DIR-MKT-EXPAND-002 · گام اول — دامپ خام فهرست درخواست مشتریان آذرملک:
 * GET admin/estate/getClientRequestList — تمام کلیدهای ردیف + جستجوی فیلد «کد».
 * قانون ۱۶: صرفاً شکار عین منبع؛ هیچ داده‌سازی.
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

const OUT = "scripts/dir-mkt-expand-002/step1-client-request-list-raw.json";

async function main(): Promise<void> {
  const session = await readMotherSession(null, "azarmelk");
  if (!session?.token) throw new Error("no azarmelk token in vault");
  console.log("via:", session.via, "· token len:", session.token.length);

  const base = "https://api.azarmelk.com";
  const pages: unknown[] = [];
  // سه صفحهٔ نخست (۱۵۰ ردیف) — شکل ردیف تکرار نمی‌شود؛ فقط کلیدها را می‌سنجیم
  for (const [page, limit] of [[1, 50], [2, 50]] as const) {
    const res = await fetch(`${base}/api/v1/admin/estate/getClientRequestList?page=${page}&limit=${limit}`, {
      headers: { Authorization: `Bearer ${session.token}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    console.log(`page ${page}: HTTP ${res.status}`);
    if (!res.ok) continue;
    const json = (await res.json()) as unknown;
    pages.push(json);
    const env = json as { data?: unknown; meta?: Record<string, unknown> };
    const rows = (Array.isArray(env.data) ? env.data : env) as Array<Record<string, unknown>>;
    if (Array.isArray(rows) && rows.length > 0 && page === 1) {
      console.log("row count page1:", rows.length);
      console.log("=== کلیدهای ردیف اول (کامل) ===");
      console.log(JSON.stringify(Object.keys(rows[0]), null, 1));
      console.log("=== ردیف اول خام (کامل) ===");
      console.log(JSON.stringify(rows[0], null, 1).slice(0, 3500));
      // جستجوی هر فیلدی که «کد» باشد
      const codeish = Object.entries(rows[0]).filter(([k, v]) =>
        /code|Code|id|Id|number|Number|track|شناسه|کد/i.test(k) || (typeof v === "string" && /^\d{2,8}$/.test(v)),
      );
      console.log("=== فیلدهای کدگونهٔ ردیف اول ===");
      for (const [k, v] of codeish) console.log(`  ${k} = ${JSON.stringify(v)}`);
      if (rows[1]) {
        console.log("=== فیلدهای کدگونهٔ ردیف دوم (مقایسه) ===");
        for (const [k, v] of Object.entries(rows[1]).filter(([k]) => /code|Code|number|Number|track/i.test(k))) {
          console.log(`  ${k} = ${JSON.stringify(v)}`);
        }
      }
    }
    if (env.meta) console.log("meta:", JSON.stringify(env.meta));
  }
  const { writeFileSync } = await import("node:fs");
  writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), pages }, null, 2), "utf8");
  console.log("saved →", OUT);
}
main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
