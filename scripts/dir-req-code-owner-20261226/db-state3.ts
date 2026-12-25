import Database from "better-sqlite3";
const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
db.pragma("busy_timeout = 15000");
function q(label: string, sql: string) {
  try {
    const rows = db.prepare(sql).all() as Record<string, unknown>[];
    console.log(`\n=== ${label} ===`);
    if (rows.length === 0) { console.log("(no rows)"); return; }
    for (const r of rows) console.log(JSON.stringify(r).slice(0, 1200));
  } catch (e) { console.log(`\n=== ${label} === ERROR: ${String(e).slice(0, 300)}`); }
}

q("DepartmentSession rows", `SELECT id, department, via, obtainedAt, expiresAt, length(payloadEnc) encLen FROM DepartmentSession`);
q("KSH M2 rows detail", `SELECT id, requestCode, customerName, customerMobile, actorName, actorCode, status, createdAt, updatedAt, sourceRunId FROM RequestRecord WHERE source LIKE 'kalanshahr%'`);
q("RLM M2 full sample", `SELECT id, requestCode, customerName, customerMobile, actorName, title, status, armRegistrationJson, createdAt FROM RequestRecord WHERE source='royalmelk' LIMIT 3`);
q("AZM M2 full sample", `SELECT id, requestCode, customerName, customerMobile, actorName, title, status, createdAt FROM RequestRecord WHERE source='azarmelk' LIMIT 3`);
