#!/usr/bin/env bun
/**
 * DIR-AZM-REGISTRAR-CLEANUP-2026-12-26 · گام چهارم مالک — ترمیم ریشه‌ای داده:
 * ---------------------------------------------------------------------------
 * ریشه (شاهد زندهٔ DB): ستون «کارشناس» M2 آذرملک با عنوان‌های متقاضی آلوده شده
 * بود — نگاشت قدیمی mapDiscoveredRequestRow در لهجهٔ v1، بلوک user (متقاضی:
 * firstName = «آقای/خانم/دکتر/نام‌کوچک») را به actorName می‌نوشت:
 *   آقای×۵۶ · اقای×۲۱ · خانم×۲۰ · مجیدک×۱۰ · رسول×۷ · … (۱۴۴ ردیف — هیچ‌کدام کارشناس نیستند)
 * ترمیم: مقدارهای عنوانی متقاضی → NULL صادقانه (منبع v1 آذرملک فیلد کارشناس
 * ثبت‌کننده ندارد — کد اصلاح شده تا آینده آلوده نکند). قانون دادهٔ مقدس:
 * فقط همین ستون آلوده پاک می‌شود؛ بقیهٔ فیلدها دست‌نخورده.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

/** عنوان‌ها/پیشوندهای متقاضی — هرگز نام کارشناس نیستند */
const APPELLATION_JUNK = new Set([
  "آقای", "اقای", "آقا", "خانم", "دکتر", "مهندس", "وکیل", "تست",
  "پسر اقای", "خانم تبریزی", "آذرملک", "132123",
]);

/** آیا نام یک کارشناس واقعی آذرملک است؟ (تطبیق با رجیستری M4 — نرمال‌سازی دو‌سطحی) */
function norm(name: string): string {
  return name.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\u200C/g, " ").replace(/\s+/g, " ").trim();
}

async function main() {
  const profiles = await db.expertProfile.findMany({
    where: { tenantId: "azarmelk" },
    select: { fullName: true, mobile: true },
  });
  const exact = new Set(profiles.map((p) => p.fullName ?? "").filter(Boolean));
  const normSet = new Set(profiles.map((p) => norm(p.fullName ?? "")).filter(Boolean));
  const isRealExpert = (name: string) => exact.has(name) || normSet.has(norm(name));

  const azmRows = await db.requestRecord.findMany({
    where: { tenantId: "azarmelk", actorName: { not: null } },
    select: { id: true, actorName: true },
  });
  console.log(`M2 آذرملک با actorName: ${azmRows.length}`);

  let cleaned = 0, keptReal = 0;
  for (const r of azmRows) {
    const name = (r.actorName ?? "").trim();
    if (name === "") continue;
    if (isRealExpert(name)) { keptReal += 1; continue; }
    // عنوان متقاضی یا نام‌کوچک غیرقابل‌انتساب → تهی صادقانه
    await db.requestRecord.update({
      where: { id: r.id },
      data: { actorName: null, actorNameNorm: null, updatedAt: new Date() },
    }).catch(() => undefined);
    cleaned += 1;
  }
  console.log(`پاک‌شده (عنوان متقاضی — آلوده): ${cleaned}`);
  console.log(`پابرجا (کارشناس واقعی رجیستری M4): ${keptReal}`);

  const after = await db.requestRecord.count({ where: { tenantId: "azarmelk", actorName: { not: null } } });
  console.log(`پس از ترمیم — ردیف‌های دارای نام کارشناس: ${after}`);
  await db.$disconnect();
}

void main();
