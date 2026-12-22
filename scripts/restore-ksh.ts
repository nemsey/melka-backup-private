/** Restore kalanshahr mother-session row recovered from old DB frames (DIR-TOKEN-EXTRACT-001) */
import { Database } from "bun:sqlite";
import { readFileSync } from "fs";
const payloadEnc = readFileSync("/tmp/ksh-payloadEnc.b64", "utf8").trim();
const db = new Database("/home/z/my-project/db/custom.db");
const existing = db.query("SELECT COUNT(*) as c FROM DepartmentSession WHERE department = 'kalanshahr'").get() as any;
if (existing.c === 0) {
  db.run(
    "INSERT INTO DepartmentSession (id, department, payloadEnc, via, obtainedAt, expiresAt, createdAt, updatedAt) VALUES (?, 'kalanshahr', ?, 'rest-login', ?, ?, ?, ?)",
    ["cmxpr2h1q002mqaabooy4id7r", payloadEnc, 1797402546636, 1797702546000, 1797402546638, 1797402546638],
  );
  console.log("RESTORED kalanshahr mother session (JWT exp 2026-12-19T17:49:06Z)");
} else {
  console.log("kalanshahr row already present");
}
for (const r of db.query("SELECT department, via, datetime(obtainedAt/1000, 'unixepoch') as obt, datetime(expiresAt/1000, 'unixepoch') as exp FROM DepartmentSession").all() as any[]) {
  console.log(JSON.stringify(r));
}
db.close();
