import Database from "better-sqlite3";
const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
db.pragma("busy_timeout = 15000");
const row = db.prepare(`
  SELECT propertyCode, detailsJson FROM PropertyRecord
  WHERE propertyCode LIKE 'RML-%' AND detailsJson LIKE '%ownerships (authed)%' LIMIT 1`).get() as { propertyCode: string; detailsJson: string } | undefined;
if (!row) { console.log("no row"); process.exit(0); }
const arr = JSON.parse(row.detailsJson) as Array<{ label: string; value: string }>;
console.log("propertyCode:", row.propertyCode);
for (const x of arr) console.log(`  ${x.label}: ${x.value.slice(0, 200)}`);
