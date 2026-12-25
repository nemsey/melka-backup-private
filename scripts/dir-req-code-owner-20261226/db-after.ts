import Database from "better-sqlite3";
const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
db.pragma("busy_timeout = 15000");
function q(label: string, sql: string) {
  const rows = db.prepare(sql).all() as Record<string, unknown>[];
  console.log(`\n=== ${label} ===`);
  if (rows.length === 0) { console.log("(no rows)"); return; }
  for (const r of rows) console.log(JSON.stringify(r));
}

q("M2 کارشناس by source — AFTER repair", `
  SELECT source, COUNT(*) total,
    SUM(CASE WHEN actorName IS NULL OR actorName='' THEN 1 ELSE 0 END) emptyActor
  FROM RequestRecord WHERE source IN ('royalmelk','azarmelk','kalanshahr') OR tenantId IN ('royalmelk','azarmelk','kalanshahr')
  GROUP BY source ORDER BY source`);

q("RLM actorName distribution", `
  SELECT actorName, COUNT(*) n FROM RequestRecord WHERE source='royalmelk' GROUP BY actorName ORDER BY n DESC`);

q("AZM actorName remaining", `
  SELECT actorName, COUNT(*) n FROM RequestRecord WHERE source='azarmelk' GROUP BY actorName ORDER BY n DESC LIMIT 8`);

q("RLM samples with actorCode", `
  SELECT requestCode, substr(customerName,1,20) cust, actorName, actorCode FROM RequestRecord WHERE source='royalmelk' LIMIT 6`);

q("KSH rows", `
  SELECT requestCode, actorName, actorCode FROM RequestRecord WHERE tenantId='kalanshahr'`);
