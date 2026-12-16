/** بازیابی سشن‌های پاک‌شدهٔ خزانه از پشتیبان چرخشی ۰۷:۵۷ (شاهد زندهٔ حادثهٔ پاک‌سازی مخرب) */
import { Database } from "bun:sqlite";

const src = new Database("/home/z/my-project/upload/.data/rolling/live-2026-12-16T07-57-24-306.db", { readonly: true });
const dst = new Database("/home/z/my-project/db/custom.db");

for (const dept of ["azarmelk", "kalanshahr"]) {
  const row = src.query("SELECT * FROM DepartmentSession WHERE department = ?").get(dept) as any;
  if (!row) { console.log(`${dept}: not in backup!`); continue; }
  const existing = dst.query("SELECT COUNT(*) as c FROM DepartmentSession WHERE department = ?").get(dept) as any;
  if (existing.c > 0) { console.log(`${dept}: already present, skip`); continue; }
  dst.run(
    "INSERT INTO DepartmentSession (id, department, payloadEnc, via, obtainedAt, expiresAt, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [row.id, row.department, row.payloadEnc, row.via, row.obtainedAt, row.expiresAt, row.createdAt, row.updatedAt],
  );
  console.log(`${dept}: RESTORED (via=${row.via}, horizon=${new Date(row.expiresAt).toISOString()})`);
}
for (const r of dst.query("SELECT department, via, datetime(expiresAt/1000,'unixepoch') as exp FROM DepartmentSession ORDER BY department").all() as any[]) {
  console.log(`  live: ${r.department} (via=${r.via}, exp=${r.exp})`);
}
src.close(); dst.close();
