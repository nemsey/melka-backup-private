/**
 * DIR-DEPT-OWNER-DEEP-001 — پروب ۲: جزئیات خام وضعیت کشف + کلید سشن‌های خزانه
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  console.log("═══ A) جزئیات خام SyncJobState ═══");
  const jobs = await db.syncJobState.findMany({
    where: { OR: [{ jobId: { startsWith: "dept-disc-" } }, { jobId: { startsWith: "dept-" } }] },
    orderBy: { updatedAt: "desc" },
  });
  for (const j of jobs) {
    console.log(`\n▶ ${j.jobId} · status=${j.status} · updatedAt=${j.updatedAt?.toISOString()}`);
    console.log("  detail=" + JSON.stringify(j.detail));
  }

  console.log("\n═══ B) خزانهٔ سشن مادر — کلیدها (بدون رمزگشایی بار) ═══");
  const rows = await db.$queryRawUnsafe(
    `SELECT id, key, length(payload) as payloadLen, updatedAt FROM DepartmentSession ORDER BY updatedAt DESC`,
  ) as Array<{ id: string; key: string | null; payloadLen: number | null; updatedAt: string }>;
  for (const r of rows) {
    console.log(`▶ key=${r.key} · payloadLen=${r.payloadLen} · updatedAt=${r.updatedAt}`);
  }
  if (rows.length === 0) console.log("(خالی)");

  console.log("\n═══ C) اسکیمای جدول DepartmentSession ═══");
  const info = await db.$queryRawUnsafe(`PRAGMA table_info(DepartmentSession)`);
  for (const c of info as Array<{ name: string; type: string }>) console.log(`  · ${c.name} (${c.type})`);

  await db.$disconnect();
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
