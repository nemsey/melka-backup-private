import Database from "better-sqlite3";
const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
db.pragma("busy_timeout = 15000");
function q(label: string, sql: string) {
  const rows = db.prepare(sql).all() as Record<string, unknown>[];
  console.log(`\n=== ${label} ===`);
  if (rows.length === 0) { console.log("(no rows)"); return; }
  for (const r of rows) console.log(JSON.stringify(r));
}
q("M1 owner coverage by dept (current)", `
  SELECT CASE
    WHEN propertyCode LIKE 'RML-%' THEN 'RLM'
    WHEN propertyCode LIKE 'KSH-%' THEN 'KSH'
    WHEN propertyCode LIKE 'AZM-%' THEN 'AZM'
    WHEN propertyCode LIKE 'MKT-%' THEN 'MKT'
    WHEN propertyCode LIKE 'ASH-%' THEN 'ASH'
    ELSE 'MTB/other' END dept,
  COUNT(*) n,
  SUM(CASE WHEN rawOwnerName IS NULL OR rawOwnerName='' THEN 1 ELSE 0 END) noRawOwnerName,
  SUM(CASE WHEN ownerMobile IS NULL OR ownerMobile='' THEN 1 ELSE 0 END) noOwnerMobile,
  SUM(CASE WHEN detailsJson LIKE '%ownerships (authed)%' THEN 1 ELSE 0 END) hasOwnershipLabel
  FROM PropertyRecord GROUP BY dept ORDER BY n DESC`);
q("M1 RLM detailsJson sample (labels)", `
  SELECT propertyCode, substr(detailsJson,1,300) dj FROM PropertyRecord WHERE propertyCode LIKE 'RML-%' LIMIT 2`);
q("M1 KSH detailsJson sample (labels)", `
  SELECT propertyCode, substr(detailsJson,1,300) dj FROM PropertyRecord WHERE propertyCode LIKE 'KSH-%' LIMIT 2`);
