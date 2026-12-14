/**
 * DIR-DEPT-OWNER-DEEP-001 — اجرای زندهٔ چرخهٔ کشف سه دپارتمان (KSH/RLM/AZM)
 * پس از ارتقای موتور — شاهد زندهٔ وضعیت (قانون ۱۶: صداقت کامل)
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  console.log("═══ اجرای زندهٔ کشف (موتور ارتقایافته) ═══");
  const { runJahatDiscoveryAll, clearJahatSession } = await import(
    "@/lib/integrations/jahat/owner-discovery"
  );
  for (const key of ["kalanshahr", "royalmelk", "azarmelk"]) clearJahatSession(key);
  const stages = await runJahatDiscoveryAll(db, { source: "manual" });
  for (const s of stages) {
    console.log(
      `\n▶ ${s.department}: state=${s.state} · ran=${s.ran} · endpoint=${s.endpoint ?? "—"} · ${s.durationMs}ms`,
    );
    if (s.detail) console.log(`   detail: ${s.detail.slice(0, 260)}`);
  }

  console.log("\n═══ وضعیت خزانهٔ سشن مادر پس از چرخه ═══");
  const sessions = await db.departmentSession.findMany({ select: { department: true, via: true, obtainedAt: true, expiresAt: true } });
  for (const s of sessions) {
    console.log(`▶ ${s.department} · via=${s.via} · expires=${s.expiresAt?.toISOString()}`);
  }
  if (sessions.length === 0) console.log("(خالی)");

  console.log("\n═══ شمارش نهایی M1/M2 دپارتمان‌ها ═══");
  for (const key of ["kalanshahr", "royalmelk", "azarmelk"]) {
    const [listings, owners, requests] = await Promise.all([
      db.propertyRecord.count({ where: { tenantId: key } }),
      db.propertyRecord.count({ where: { tenantId: key, rawOwnerName: { not: null } } }),
      db.requestRecord.count({ where: { tenantId: key } }),
    ]);
    console.log(`▶ ${key}: آگهی=${listings} · مالک‌پر=${owners} · درخواست=${requests}`);
  }
  await db.$disconnect();
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
