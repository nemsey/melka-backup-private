// DIR-HYPER-RESILIENCE-002 — ترمیم علامت‌های نرم با کلید نادرست (ناشی از باگ همین جلسه، پیش از پخش)
// ردیف‌های غیبتِ «همه» حاصل مقایسهٔ کلید ناهم‌دامنه بودند؛ حذف و باز-علامت‌گذاری صحیح
import { applyPlatformEnvFallbacks } from "@/lib/platform-env";
applyPlatformEnvFallbacks();
const { db } = await import("@/lib/db");
const { syncJahatDepartment } = await import("@/lib/integrations/jahat/sync");

// ۱) حذف علامت‌های نادرست (همهٔ ردیف‌ها غایب شمرده شده بودند — دادهٔ کتاب‌خانه‌ای همین جلسه)
const del = await db.departmentMissingMark.deleteMany({});
console.log(JSON.stringify({ removedWrongMarks: del.count }));

// ۲) باز-علامت‌گذاری صحیح با کلیدهای هم‌دامنه (سینک زندهٔ هر سه دپارتمان)
for (const key of ["kalanshahr", "royalmelk", "azarmelk"]) {
  const stage = await syncJahatDepartment(db, key, { source: "manual" });
  console.log(JSON.stringify({ dept: key, ran: stage.ran, error: stage.error, circuit: stage.circuit ?? null,
    listings: stage.listings ? { sourceTotal: stage.listings.sourceTotal, created: stage.listings.created, updated: stage.listings.updated } : null,
    experts: stage.experts ? { advisors: stage.experts.advisorsAtSource } : null }));
}
const marks = await db.departmentMissingMark.groupBy({ by: ["department"], _count: { _all: true } });
console.log(JSON.stringify({ softMarksNow: marks }));
await db.$disconnect?.();
process.exit(0);
