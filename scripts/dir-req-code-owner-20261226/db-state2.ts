import Database from "better-sqlite3";
const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
db.pragma("busy_timeout = 15000");
function q(label: string, sql: string) {
  const t0 = Date.now();
  try {
    const rows = db.prepare(sql).all() as Record<string, unknown>[];
    console.log(`\n=== ${label} (${Date.now() - t0}ms) ===`);
    if (rows.length === 0) { console.log("(no rows)"); return; }
    for (const r of rows) console.log(JSON.stringify(r));
  } catch (e) { console.log(`\n=== ${label} === ERROR: ${String(e).slice(0, 300)}`); }
}

const mode = process.argv[2] ?? "all";

if (mode === "all" || mode === "m1") {
  q("M1 by propertyCode prefix", `
    SELECT CASE
      WHEN propertyCode LIKE 'RML-%' THEN 'RML'
      WHEN propertyCode LIKE 'KSH-%' THEN 'KSH'
      WHEN propertyCode LIKE 'AZM-%' THEN 'AZM'
      WHEN propertyCode LIKE 'MKT-%' THEN 'MKT'
      WHEN propertyCode LIKE 'ASH-%' THEN 'ASH'
      ELSE 'numeric/other' END dept,
    COUNT(*) n,
    SUM(CASE WHEN ownerName IS NULL OR ownerName='' THEN 1 ELSE 0 END) noOwnerName,
    SUM(CASE WHEN ownerMobile IS NULL OR ownerMobile='' THEN 1 ELSE 0 END) noOwnerMobile,
    SUM(CASE WHEN rawOwnerName IS NULL OR rawOwnerName='' THEN 1 ELSE 0 END) noRawOwnerName,
    SUM(CASE WHEN rawOwnerMobile IS NULL OR rawOwnerMobile='' THEN 1 ELSE 0 END) noRawOwnerMobile
    FROM PropertyRecord GROUP BY dept ORDER BY n DESC`);
  q("M1 RLM samples", `
    SELECT propertyCode, substr(title,1,25) t, ownerName, ownerMobile, rawOwnerName, rawOwnerMobile
    FROM PropertyRecord WHERE propertyCode LIKE 'RML-%' LIMIT 8`);
  q("M1 KSH samples", `
    SELECT propertyCode, substr(title,1,25) t, ownerName, ownerMobile, rawOwnerName, rawOwnerMobile
    FROM PropertyRecord WHERE propertyCode LIKE 'KSH-%' LIMIT 8`);
}
if (mode === "all" || mode === "m2") {
  q("M2 RLM rows", `
    SELECT requestCode, substr(customerName,1,25) cust, actorName, actorCode, substr(status,1,18) st
    FROM RequestRecord WHERE source='royalmelk' LIMIT 12`);
  q("M2 KSH rows", `
    SELECT requestCode, substr(customerName,1,25) cust, actorName, actorCode, substr(status,1,18) st
    FROM RequestRecord WHERE source LIKE 'kalanshahr%' LIMIT 12`);
  q("M2 AZM bogus-actor count", `
    SELECT COUNT(*) n FROM RequestRecord
    WHERE source='azarmelk' AND actorName IS NOT NULL AND actorName != ''
      AND (customerName = actorName OR customerName LIKE actorName || ' %')`);
  q("M2 AZM empty-actor samples", `
    SELECT requestCode, substr(customerName,1,25) cust, actorName FROM RequestRecord
    WHERE source='azarmelk' AND (actorName IS NULL OR actorName='') LIMIT 8`);
  q("M2 MKT reference", `
    SELECT requestCode, substr(customerName,1,20) cust, actorName, actorCode FROM RequestRecord WHERE source='melketun' LIMIT 5`);
}
