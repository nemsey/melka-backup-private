/**
 * اجرای واقعی گام اول — پیوند طلایی امضای ملک برای مالک M1 دپارتمان ASH
 * (DIR-ASH-GOLDEN100-20261227)
 */
import { runAshOwnerGoldenJoin } from "@/lib/integrations/ashyaneh/ash-owner-join";
import { db } from "@/lib/db";

async function main() {
  const stats = await runAshOwnerGoldenJoin(db, { source: "manual" });
  console.log("\n═══ نتیجهٔ شاهکار گام اول (ASH مالک M1) ═══");
  console.log(`state: ${stats.state} · ran: ${stats.ran}`);
  console.log(`آگهی ASH: ${stats.ashTotal}`);
  console.log(`امضادار: ${stats.joinable}`);
  console.log(`پیوند یکتا (مالک نوشته شد): ${stats.uniqueJoined}`);
  console.log(`مبهم (رد صادقانه): ${stats.ambiguous}`);
  console.log(`بی‌هم‌امضا: ${stats.noMatch}`);
  console.log(`گارد کارشناس (نکتهٔ مهم): ${stats.expertGuard}`);
  console.log(`مالک داشبوردی موجود (قانون ۴): ${stats.alreadyOwned}`);
  console.log(`شاخص بین‌دپارتمانی: ${stats.indexRows} ردیف مالک اثبات‌شده`);
  console.log(`پوشش نهایی: نام=${stats.ownerNamed} · موبایل=${stats.ownerMobiled}`);
  console.log(`جزئیات: ${stats.detail}`);
  console.log(`مدت: ${stats.durationMs}ms`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
