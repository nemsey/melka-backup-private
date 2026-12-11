// probe-db.ts — وضعیت زندهٔ دیتابیس برای دستور سه‌گانهٔ مالک
// ۱) DepartmentCredential (خزانهٔ AES-256) ۲) SyncJobState کارهای دپارتمان
// ۳) پوشش اطلاعات مالک M1 (ownerMobile) به تفکیک tenant
// ۴) درخواست‌های دپارتمان‌ها در کاتالوگ ARM (M2) و متقاضی آن‌ها
import Database from "better-sqlite3";

const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });

const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r: any) => r.name);
console.log("TABLES:", tables.filter((t: string) => /credential|job|sync|property|request|expert/i.test(t)).join(", "));

// ۱) خزانهٔ اعتبارنامه
try {
  const creds = db.prepare("SELECT department, username, secret_kind AS secretKind, login_mode AS loginMode, last_status as lastStatus FROM DepartmentCredential").all();
  console.log("\n== DepartmentCredential rows:", creds.length);
  for (const c of creds) console.log(JSON.stringify(c));
} catch (e: any) { console.log("cred ERR:", e.message); }

// ۲) وضعیت کارهای دپارتمان
try {
  const jobs = db.prepare("SELECT jobId, status, updatedAt FROM SyncJobState WHERE jobId LIKE 'dept%' ORDER BY jobId").all();
  console.log("\n== dept* SyncJobState rows:", jobs.length);
  for (const j of jobs) console.log(JSON.stringify(j));
} catch (e: any) { console.log("job ERR:", e.message); }

// ۳) پوشش اطلاعات مالک M1 به تفکیک tenant
try {
  const cov = db.prepare(`SELECT tenantId, COUNT(*) AS total, SUM(CASE WHEN ownerMobile IS NOT NULL AND ownerMobile != '' THEN 1 ELSE 0 END) AS withMobile, SUM(CASE WHEN rawOwnerName IS NOT NULL AND rawOwnerName != '' THEN 1 ELSE 0 END) AS withName FROM PropertyRecord GROUP BY tenantId`).all();
  console.log("\n== PropertyRecord owner coverage by tenant:");
  for (const c of cov) console.log(JSON.stringify(c));
} catch (e: any) { console.log("prop ERR:", e.message); }

// ۴) کاتالوگ درخواست ARM به تفکیک tenant + متقاضی
try {
  const req = db.prepare(`SELECT tenantId, COUNT(*) AS total, SUM(CASE WHEN customerName IS NOT NULL AND customerName != '' THEN 1 ELSE 0 END) AS withCustomer, SUM(CASE WHEN customerMobile IS NOT NULL AND customerMobile != '' THEN 1 ELSE 0 END) AS withMobile FROM RequestRecord GROUP BY tenantId`).all();
  console.log("\n== RequestRecord applicant coverage by tenant:");
  for (const c of req) console.log(JSON.stringify(c));
} catch (e: any) { console.log("req ERR:", e.message); }

db.close();
