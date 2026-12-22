#!/usr/bin/env bun
/**
 * DIR-KSH-RLM-MASTER-001 · گام سوم مالک — چرخهٔ زندهٔ کشف شاهکار (KSH/RLM/AZM)
 * با موتور ارتقایافته: استخر ادعاپذیر pending (M2 متقاضی+قیمت) + آدرس کامل v1 (گام چهارم).
 * شاهد زندهٔ وضعیت هر دپارتمان (قانون ۱۶: صداقت کامل).
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  console.log("═══ چرخهٔ زندهٔ کشف (موتور DIR-KSH-RLM-MASTER-001) ═══");
  const { runJahatOwnerDiscovery, clearJahatSession } = await import(
    "@/lib/integrations/jahat/owner-discovery"
  );
  for (const key of ["royalmelk", "kalanshahr", "azarmelk"] as const) {
    clearJahatSession(key);
    const s = await runJahatOwnerDiscovery(db, key, { source: "manual" });
    console.log(
      `\n▶ ${key}: state=${s.state} · endpoint=${s.endpoint ?? "—"} · ${s.durationMs}ms`,
    );
    if (s.detail) console.log(`   detail: ${s.detail.slice(0, 300)}`);
  }

  console.log("\n═══ شمارش نهایی دپارتمان‌ها (M1/M2/M4 + پوشش مالک/آدرس) ═══");
  for (const key of ["royalmelk", "kalanshahr", "azarmelk"] as const) {
    const [listings, owners, requests, addrFull] = await Promise.all([
      db.propertyRecord.count({ where: { tenantId: key } }),
      db.propertyRecord.count({ where: { tenantId: key, rawOwnerName: { not: null } } }),
      db.requestRecord.count({ where: { tenantId: key } }),
      db.propertyRecord.count({ where: { tenantId: key, address: { not: null, not: "" } } }),
    ]);
    const m2price = await db.requestRecord.count({ where: { tenantId: key, OR: [{ priceFrom: { not: null } }, { priceTo: { not: null } }] } });
    console.log(`▶ ${key}: M1=${listings} · مالک‌پر=${owners} · آدرس‌پر=${addrFull} · M2=${requests} (باقیمت=${m2price})`);
  }
  await db.$disconnect();
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
