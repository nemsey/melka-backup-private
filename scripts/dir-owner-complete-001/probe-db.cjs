// probe-db.cjs — وضعیت زندهٔ دیتابیس برای دستور سه‌گانهٔ مالک
const Database = require("better-sqlite3");
const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });

try {
  const creds = db.prepare("SELECT department, username, secret_kind AS secretKind, login_mode AS loginMode, last_status AS lastStatus, last_error AS lastError FROM DepartmentCredential").all();
  console.log("== DepartmentCredential rows:", creds.length);
  for (const c of creds) console.log(JSON.stringify(c));
} catch (e) { console.log("cred ERR:", e.message); }

try {
  const jobs = db.prepare("SELECT jobId, status, updatedAt FROM SyncJobState WHERE jobId LIKE 'dept%' ORDER BY jobId").all();
  console.log("\n== dept* SyncJobState rows:", jobs.length);
  for (const j of jobs) console.log(JSON.stringify(j));
} catch (e) { console.log("job ERR:", e.message); }

try {
  const cov = db.prepare("SELECT tenantId, COUNT(*) AS total, SUM(CASE WHEN ownerMobile IS NOT NULL AND ownerMobile != '' THEN 1 ELSE 0 END) AS withMobile, SUM(CASE WHEN rawOwnerName IS NOT NULL AND rawOwnerName != '' THEN 1 ELSE 0 END) AS withName FROM PropertyRecord GROUP BY tenantId").all();
  console.log("\n== PropertyRecord owner coverage by tenant:");
  for (const c of cov) console.log(JSON.stringify(c));
} catch (e) { console.log("prop ERR:", e.message); }

try {
  const req = db.prepare("SELECT tenantId, COUNT(*) AS total, SUM(CASE WHEN customerName IS NOT NULL AND customerName != '' THEN 1 ELSE 0 END) AS withCustomer, SUM(CASE WHEN customerMobile IS NOT NULL AND customerMobile != '' THEN 1 ELSE 0 END) AS withMobile FROM RequestRecord GROUP BY tenantId").all();
  console.log("\n== RequestRecord applicant coverage by tenant:");
  for (const c of req) console.log(JSON.stringify(c));
} catch (e) { console.log("req ERR:", e.message); }

db.close();
