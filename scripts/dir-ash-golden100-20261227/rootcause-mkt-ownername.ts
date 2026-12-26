/**
 * گام صفر — ریشه‌یابی: چه چیزی ownerName روی ۳۵۷۸ رکورد MKT نوشته؟
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  // ۱) توزیع مقادیر ownerName در MKT M1
  const m1 = await db.propertyRecord.findMany({
    where: { tenantId: "melketun" },
    select: {
      id: true, propertyCode: true, ownerName: true, ownerMobile: true,
      lastModifiedBy: true, lastModifiedAt: true, syncedAt: true,
      detailsJson: true, syncStage: true, createdAt: true,
    },
  });
  const nameCount = new Map<string, number>();
  for (const r of m1) {
    const n = (r.ownerName || "").trim();
    if (!n) continue;
    nameCount.set(n, (nameCount.get(n) || 0) + 1);
  }
  const sorted = [...nameCount.entries()].sort((a, b) => b[1] - a[1]);
  console.log(`[MKT] M1 کل=${m1.length} · نام‌دار=${m1.filter((r) => (r.ownerName || "").trim()).length}`);
  console.log(`[MKT] توزیع نام مالک (۳۰ اول):`);
  for (const [name, c] of sorted.slice(0, 30)) console.log(`   ${c}\t${name}`);

  // ۲) چند رکورد نام‌دار ownerMobile هم دارند؟
  const nameWithMobile = m1.filter((r) => (r.ownerName || "").trim() && (r.ownerMobile || "").trim());
  console.log(`\n[MKT] نام‌دار+موبایل‌دار: ${nameWithMobile.length}`);
  const nameNoMobile = m1.filter((r) => (r.ownerName || "").trim() && !(r.ownerMobile || "").trim());
  console.log(`[MKT] نام‌دار بدون موبایل: ${nameNoMobile.length}`);

  // ۳) منبع نوشتن — lastModifiedBy
  const byMod = new Map<string, number>();
  for (const r of m1) {
    const k = r.lastModifiedBy || "(null)";
    byMod.set(k, (byMod.get(k) || 0) + 1);
  }
  console.log(`\n[MKT] lastModifiedBy توزیع:`);
  for (const [k, v] of byMod) console.log(`   ${v}\t${k}`);

  // ۴) syncStage توزیع
  const byStage = new Map<string, number>();
  for (const r of m1) {
    const k = r.syncStage || "(null)";
    byStage.set(k, (byStage.get(k) || 0) + 1);
  }
  console.log(`\n[MKT] syncStage توزیع:`);
  for (const [k, v] of byStage) console.log(`   ${v}\t${k}`);

  // ۵) نمونهٔ detailsJson رکوردهای نام‌دار بدون موبایل — از کجا آمده؟
  const samples = nameNoMobile.slice(0, 3);
  for (const s of samples) {
    console.log(`\n--- نمونه ${s.propertyCode} · ownerName=${s.ownerName} · syncStage=${s.syncStage} · modBy=${s.lastModifiedBy}`);
    const dj = s.detailsJson ? JSON.parse(s.detailsJson) : null;
    if (Array.isArray(dj)) {
      for (const item of dj.slice(0, 14)) console.log(`   ${item.label} = ${String(item.value).slice(0, 70)}`);
    } else if (dj) {
      console.log(`   ${JSON.stringify(dj).slice(0, 500)}`);
    }
  }

  // ۶) رکوردهای نام‌دار: syncedAt جدیدتر از پاک‌سازی (21:39 2026-12-26)؟
  const purgeAt = new Date("2026-12-26T21:39:42Z");
  const recent = m1.filter((r) => (r.ownerName || "").trim() && r.syncedAt && r.syncedAt > purgeAt);
  console.log(`\n[MKT] نام‌دار با syncedAt پس از پاک‌سازی: ${recent.length}`);
  const older = m1.filter((r) => (r.ownerName || "").trim() && (!r.syncedAt || r.syncedAt <= purgeAt));
  console.log(`[MKT] نام‌دار با syncedAt پیش/برابر پاک‌سازی: ${older.length}`);

  // ۷) AuditLog همهٔ اکشن‌های melketun از ۲۴ ساعت اخیر
  const logs = await db.auditLog.findMany({
    where: { createdAt: { gt: new Date("2026-12-26T00:00:00Z") }, detail: { contains: "melketun" } },
    orderBy: { createdAt: "desc" },
    take: 40,
    select: { action: true, detail: true, createdAt: true },
  });
  console.log(`\n[MKT] AuditLog (همه melketun از ۲۶ دسامبر — ۴۰ آخر):`);
  for (const l of logs) console.log(`   ${l.createdAt.toISOString()} · ${l.action} · ${(l.detail || "").slice(0, 130)}`);

  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
