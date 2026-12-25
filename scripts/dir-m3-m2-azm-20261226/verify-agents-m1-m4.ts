#!/usr/bin/env bun
/**
 * DIR-AGENT-VERIFY-2026-12-26 · گام پنجم-پ مالک — راستی‌آزمایی فراکامل بینش‌ها:
 * ---------------------------------------------------------------------------
 * «بینش‌های ایجنت هوشمند کاشی‌های چهارگانه (M1 الی M4) را ... تجزیه و تحلیل کن و
 *  از صحت عملکرد و اعلام آمار صحیح آنها اطمینان حاصل کن»
 * روش: هر ایجنت زنده اجرا می‌شود (renderInsights → computeRawInsights از DB زنده)
 * و ادعاهای عددی هر بینش در برابر شمارش مستقیم DB راستی‌آزمایی می‌شود.
 * نکتهٔ «آمار از تصویر قدیمی»: هیچ لایهٔ کش/تصویری در زنجیرهٔ بینش‌ها نیست —
 * computeRawInsights هر بار از انبار زنده می‌شمارد (شاهد کد base-agent.ts:۳۵۷).
 */
import { db } from "@/lib/db";
import { armListingAgent } from "@/core/agent/arm-listing-agent";
import { armRequestAgent } from "@/core/agent/arm-request-agent";
import { transactionsContractsAgent } from "@/core/agent/transactions-contracts-agent";
import { expertAgent } from "@/core/agent/expert-agent";

interface Check { claim: string; agentValue: string; dbValue: string; pass: boolean }
const checks: Check[] = [];
const dbAny = db as unknown as Record<string, { count: (a?: unknown) => Promise<number> }>;

async function m1() {
  const t0 = Date.now();
  const res = await armListingAgent.renderInsights();
  const titles = res.insights.map((i) => `${i.domain}:${i.title}`).join(" | ");
  console.log(`\n[M1 arm-listing] ${res.insights.length} بینش (${Date.now() - t0}ms)\n  ${titles}`);
  // راستی‌آزمایی: کل آگهی‌ها (ادعای بینش حجم در صورت وجود)
  const total = await dbAny.propertyRecord.count();
  const volumeInsight = res.insights.find((i) => i.domain === "VOLUME");
  const faToEn = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,،٬\s]/g, "");
  if (volumeInsight) {
    const v = faToEn(String(volumeInsight.metrics[0]?.value ?? ""));
    checks.push({ claim: `M1 حجم کاتالوگ = ${volumeInsight.metrics[0]?.value}`, agentValue: v, dbValue: String(total), pass: v === String(total) });
  }
}

async function m2() {
  const t0 = Date.now();
  const res = await armRequestAgent.renderInsights();
  const titles = res.insights.map((i) => `${i.domain}:${i.title}`).join(" | ");
  console.log(`\n[M2 arm-requests] ${res.insights.length} بینش (${Date.now() - t0}ms)\n  ${titles}`);
  // حذفیات: نباید هیچ‌یک از بینش‌های حذف‌شده برگردد
  const bannedM2 = ["کارشناسان پردرخواست", "ترکیب وضعیت درخواست‌ها", "پوشش اطلاعات فهرست درخواست"];
  for (const b of bannedM2) {
    const found = res.insights.some((i) => i.title.includes(b));
    checks.push({ claim: `M2 حذفیات — «${b}» غایب است`, agentValue: found ? "موجود!" : "غایب", dbValue: "غایب", pass: !found });
  }
  // راستی‌آزمایی عدد حجم — دامنهٔ بینش: کاتالوگ MTB (tenantId=melk-tabriz) عین ادعا
  const total = await dbAny.requestRecord.count();
  const totalMtb = await (db as unknown as { requestRecord: { count: (a: unknown) => Promise<number> } }).requestRecord.count({ where: { tenantId: "melk-tabriz" } });
  const volume = res.insights.find((i) => i.domain === "VOLUME");
  if (volume) {
    const v = String(volume.metrics[0]?.value ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,،٬\s]/g, "");
    checks.push({ claim: "M2 کل درخواست‌های MTB = شمارش DB (دامنهٔ MTB)", agentValue: v, dbValue: String(totalMtb), pass: v === String(totalMtb) });
    void total;
  }
}

async function m3() {
  const t0 = Date.now();
  const res = await transactionsContractsAgent.renderInsights();
  const titles = res.insights.map((i) => `${i.domain}:${i.title}`).join(" | ");
  console.log(`\n[M3 transactions-contracts] ${res.insights.length} بینش (${Date.now() - t0}ms)\n  ${titles}`);
  // حذفیات
  const bannedM3 = ["کارشناسان برتر بر اساس تعداد معاملات", "قراردادهای بدون هولوگرام", "پوشش اطلاعات فهرست معاملات"];
  for (const b of bannedM3) {
    const found = res.insights.some((i) => i.title.includes(b));
    checks.push({ claim: `M3 حذفیات — «${b}» غایب است`, agentValue: found ? "موجود!" : "غایب", dbValue: "غایب", pass: !found });
  }
  // راستی‌آزمایی عدد حجم معاملات
  const total = await dbAny.transactionRecord.count();
  const volume = res.insights.find((i) => i.domain === "VOLUME");
  if (volume) {
    const v = String(volume.metrics[0]?.value ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,،٬\s]/g, "");
    const dbVal = String(total);
    // M3 کل = همهٔ tenantها؛ بینش از همهٔ ردیف‌ها می‌شمارد
    checks.push({ claim: "M3 کل معاملات = شمارش DB", agentValue: v, dbValue: dbVal, pass: v === dbVal });
  }
  // تجمیع حق‌السهم زنده ماند
  const share = res.insights.find((i) => i.domain === "SHARE_AGGREGATE");
  checks.push({ claim: "M3 بینش تجمیع حق‌السهم زنده است", agentValue: share ? "زنده" : "غایب!", dbValue: "زنده", pass: Boolean(share) });
}

async function m4() {
  const t0 = Date.now();
  const res = await expertAgent.renderInsights();
  const titles = res.insights.map((i) => `${i.domain}:${i.title}`).join(" | ");
  console.log(`\n[M4 experts] ${res.insights.length} بینش (${Date.now() - t0}ms)\n  ${titles}`);
  const total = await dbAny.expertProfile.count();
  const activeCount = await (db as unknown as { expertProfile: { count: (a: unknown) => Promise<number> } }).expertProfile.count({ where: { active: true } });
  console.log(`  (شمارش مستقیم ExpertProfile: ${total} | فعال: ${activeCount})`);
  const activity = res.insights.find((i) => i.domain === "ACTIVITY");
  if (activity) {
    // معیار نخست: «فعال — N نفر» — دامنهٔ ادعا کاربران فعال است
    const v = String(activity.metrics[0]?.value ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,،٬\s\u0666\u0660-\u0669]/g, "").replace(/[^0-9]/g, "");
    checks.push({ claim: "M4 کاربران فعال = شمارش DB (active=true)", agentValue: v, dbValue: String(activeCount), pass: v === String(activeCount) });
  }
}

await m1();
await m2();
await m3();
await m4();

console.log("\n" + "═".repeat(64));
console.log("راستی‌آزمایی ادعاهای عددی:");
let passN = 0;
for (const c of checks) {
  console.log(`${c.pass ? "✓" : "✗"} ${c.claim} — ایجنت: ${c.agentValue} | DB: ${c.dbValue}`);
  if (c.pass) passN += 1;
}
console.log(`\nنتیجه: ${passN}/${checks.length} سبز`);
console.log("نکتهٔ «آمار از تصویر قدیمی»: زنجیرهٔ بینش‌ها هر بار از DB زنده می‌شمارد —");
console.log("base-agent.renderInsights → computeRawInsights (بدون کش عددی/تصویری).");

await db.$disconnect();
process.exit(passN === checks.length ? 0 : 1);
