/**
 * DB state probe — user step 1 & 2 (2026-12-26):
 *  M2 فهرست درخواست: ستون کددرخواست + کارشناس for RLM/KSH/AZM rows
 *  M1 فهرست آگهی: ستون مالک for RLM/KSH rows
 */
import Database from "better-sqlite3";

const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });

function cols(table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((r) => r.name);
}
function q(label: string, sql: string) {
  try {
    const rows = db.prepare(sql).all() as Record<string, unknown>[];
    console.log(`\n=== ${label} ===`);
    if (rows.length === 0) { console.log("(no rows)"); return; }
    for (const r of rows) console.log(JSON.stringify(r));
  } catch (e) {
    console.log(`\n=== ${label} === ERROR: ${String(e).slice(0, 300)}`);
  }
}

console.log("RequestRecord columns:", cols("RequestRecord").join(","));
console.log("\nPropertyRecord columns:", cols("PropertyRecord").join(","));

q("M2 count by source", `SELECT source, COUNT(*) n FROM RequestRecord GROUP BY source ORDER BY n DESC`);
q("M2 completeness by source", `
  SELECT source, COUNT(*) total,
    SUM(CASE WHEN requestCode IS NULL OR requestCode='' THEN 1 ELSE 0 END) emptyCode,
    SUM(CASE WHEN actorName IS NULL OR actorName='' THEN 1 ELSE 0 END) emptyActor,
    SUM(CASE WHEN customerName IS NULL OR customerName='' THEN 1 ELSE 0 END) emptyCustomer
  FROM RequestRecord GROUP BY source ORDER BY total DESC`);
q("M2 sample dept rows", `
  SELECT source, requestCode, customerName, actorName, actorCode, status, syncStage
  FROM RequestRecord WHERE source IN ('royalmelk','kalanshahr','azarmelk') LIMIT 12`);
q("M1 count by source", `SELECT source, COUNT(*) n FROM PropertyRecord GROUP BY source ORDER BY n DESC`);
