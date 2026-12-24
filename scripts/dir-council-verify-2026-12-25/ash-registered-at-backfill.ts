#!/usr/bin/env bun
/**
 * DIR-COUNCIL-VERIFY-2026-12-25 · گام ۳-الف — ثبت واقعی «تاریخ ثبت» ردیف‌های بی‌تاریخ آشیانه
 * ---------------------------------------------------------------------------
 * منبع: detailsJson.createdAtRaw عین سایت آشیانه («یک سال پیش» · «دو ماه پیش» · …).
 * ریشه: پارسر قبلی فقط ارقام را می‌شناخت؛ ۱۷۴۴ ردیف با واژهٔ عددی بدون تاریخ ماندند.
 * مرجع زمان تقریب = detailEnrichedAt/extractedAt خود رکورد (لحظهٔ خزش — عین الگوی
 * ردیف‌های تبدیل‌شدهٔ قبلی ۳۰۶۶تایی) → تقریب صادقانه (قانون ۱۶ — عین منبع).
 * اجرا: bun --smol run scripts/dir-council-verify-2026-12-25/ash-registered-at-backfill.ts
 */
import { PrismaClient } from "@prisma/client";
import { parseAshRelativeDate } from "../../src/lib/integrations/ashyaneh/ashyaneh-public-site";

const db = new PrismaClient();
const OUT = "download/DIR-COUNCIL-VERIFY-2026-12-25/ash-registered-at-backfill.json";

type Detail = {
  createdAtRaw?: string | null;
  detailEnrichedAt?: string | null;
};

async function main() {
  console.log("═══ گام ۳-الف — بک‌فیل تاریخ ثبت آشیانه (واژه‌های عددی) ═══");
  const rows = await db.propertyRecord.findMany({
    where: { tenantId: "ashyaneh", createdAt: null },
    select: { id: true, propertyCode: true, detailsJson: true, extractedAt: true, syncedAt: true },
  } as never) as Array<{ id: string; propertyCode: string; detailsJson: string | null; extractedAt: Date | null; syncedAt: Date }>;
  console.log(`ردیف‌های بی‌تاریخ آشیانه: ${rows.length}`);

  let filled = 0, noRaw = 0, noParse = 0, noRef = 0;
  const samples: Array<{ code: string; raw: string; ref: string; result: string }> = [];
  for (const r of rows) {
    let d: Detail = {};
    try { d = JSON.parse(r.detailsJson ?? "{}") as Detail; } catch { d = {}; }
    const raw = d.createdAtRaw?.trim();
    if (!raw) { noRaw++; continue; }
    // مرجع تقریب = لحظهٔ غنی‌سازی/استخراج خود رکورد
    const refIso = d.detailEnrichedAt ?? (r.extractedAt ? new Date(r.extractedAt).toISOString() : null);
    const ref = refIso ? new Date(refIso) : (r.syncedAt ? new Date(r.syncedAt) : null);
    if (!ref || Number.isNaN(ref.getTime())) { noRef++; continue; }
    const approx = parseAshRelativeDate(raw, ref);
    if (!approx || Number.isNaN(approx.getTime())) { noParse++; continue; }
    await db.propertyRecord.update({ where: { id: r.id }, data: { createdAt: approx, updatedAt: new Date() } as never });
    filled++;
    if (samples.length < 5) samples.push({ code: r.propertyCode, raw, ref: ref.toISOString().slice(0, 10), result: approx.toISOString().slice(0, 10) });
  }

  const total = await db.propertyRecord.count({ where: { tenantId: "ashyaneh" } } as never) as number;
  const withDate = await db.propertyRecord.count({ where: { tenantId: "ashyaneh", createdAt: { not: null } } } as never) as number;

  await db.auditLog.create({ data: {
    action: "ASH_DATE_BACKFILL",
    actor: "GLM",
    detail: `DIR-COUNCIL-VERIFY-2026-12-25 گام ۳-الف — filled=${filled} · noRaw=${noRaw} · noParse=${noParse} · noRef=${noRef} · coverage=${withDate}/${total}`,
    createdAt: new Date(),
  } } as never);

  await Bun.write(OUT, JSON.stringify({
    directive: "DIR-COUNCIL-VERIFY-2026-12-25",
    step: "گام ۳-الف — تاریخ ثبت آشیانه از createdAtRaw (واژه‌های عددی)",
    at: new Date().toISOString(),
    law: "تقریب صادقانه از عبارت نسبی عین منبع + مرجع لحظهٔ خزش (detailEnrichedAt)",
    result: { filled, noRaw, noParse, noRef, coverage: `${withDate}/${total}` },
    samples,
  }, null, 2));

  console.log(`نتیجه: filled=${filled} · noRaw=${noRaw} · noParse=${noParse} · noRef=${noRef}`);
  console.log(`پوشش تاریخ ثبت آشیانه: ${withDate}/${total}`);
  for (const s of samples) console.log(`  نمونه: ${s.code} «${s.raw}» (مرجع ${s.ref}) → ${s.result}`);
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
