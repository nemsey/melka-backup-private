#!/usr/bin/env bun
/**
 * DIR-COUNCIL-VERIFY-2026-12-25 · گام ۳-ب — ثبت واقعی «تاریخ ثبت» ردیف‌های بی‌تاریخ ملکتون
 * ---------------------------------------------------------------------------
 * منبع: detailsJson.site_created_at عین سایت عمومی ملکتون («۲۱ آذر ۱۴۰۵ - ساعت: ۱۲:۴۱»).
 * ریشه: دیمن خزش ۰۰۴ این مقدار را فقط به‌صورت متن خام در detailsJson می‌نوشت و
 * ستون createdAt را پر نمی‌کرد (۶۰۱ ردیف بی‌تاریخ — شاهد DB).
 * تبدیل شمسی→میلادی با همان منبع یگانهٔ پروژه (src/lib/jalali.ts).
 * اجرا: bun --smol run scripts/dir-council-verify-2026-12-25/mkt-registered-at-backfill.ts
 */
import { PrismaClient } from "@prisma/client";
import { jalaliToGregorian } from "../../src/lib/jalali";

const db = new PrismaClient();
const OUT = "download/DIR-COUNCIL-VERIFY-2026-12-25/mkt-registered-at-backfill.json";

const MKT_MONTHS: Record<string, number> = {
  "فروردین": 1, "اردیبهشت": 2, "خرداد": 3, "تیر": 4, "مرداد": 5, "شهریور": 6,
  "مهر": 7, "آبان": 8, "آذر": 9, "دی": 10, "بهمن": 11, "اسفند": 12,
};

function parseMktSiteDate(raw: unknown): Date | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const m = raw.match(/(\d{1,2})\s+([\u0600-\u06FF]+)\s+(\d{4})/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = MKT_MONTHS[m[2]];
  const year = Number(m[3]);
  if (!month || !day || !year) return null;
  const tm = raw.match(/(\d{1,2}):(\d{2})/);
  const [gYear, gMonth, gDay] = jalaliToGregorian(year, month, day);
  const d = new Date(Date.UTC(gYear, gMonth - 1, gDay, tm ? Number(tm[1]) : 0, tm ? Number(tm[2]) : 0));
  return Number.isFinite(d.getTime()) ? d : null;
}

async function main() {
  console.log("═══ گام ۳-ب — بک‌فیل تاریخ ثبت ملکتون (site_created_at شمسی) ═══");
  const rows = await db.propertyRecord.findMany({
    where: { tenantId: "melketun", createdAt: null },
    select: { id: true, propertyCode: true, detailsJson: true },
  } as never) as Array<{ id: string; propertyCode: string; detailsJson: string | null }>;
  console.log(`ردیف‌های بی‌تاریخ ملکتون: ${rows.length}`);

  let filled = 0, noRaw = 0, noParse = 0;
  const samples: Array<{ code: string; raw: string; result: string }> = [];
  for (const r of rows) {
    let d: Record<string, unknown> = {};
    try { d = JSON.parse(r.detailsJson ?? "{}") as Record<string, unknown>; } catch { d = {}; }
    const raw = typeof d.site_created_at === "string" ? d.site_created_at : null;
    if (!raw) { noRaw++; continue; }
    const date = parseMktSiteDate(raw);
    if (!date) { noParse++; continue; }
    await db.propertyRecord.update({ where: { id: r.id }, data: { createdAt: date, updatedAt: new Date() } as never });
    filled++;
    if (samples.length < 5) samples.push({ code: r.propertyCode, raw, result: date.toISOString().slice(0, 16).replace("T", " ") });
  }

  const total = await db.propertyRecord.count({ where: { tenantId: "melketun" } } as never) as number;
  const withDate = await db.propertyRecord.count({ where: { tenantId: "melketun", createdAt: { not: null } } } as never) as number;

  await db.auditLog.create({ data: {
    action: "MKT_DATE_BACKFILL",
    actor: "GLM",
    detail: `DIR-COUNCIL-VERIFY-2026-12-25 گام ۳-ب — filled=${filled} · noRaw=${noRaw} · noParse=${noParse} · coverage=${withDate}/${total}`,
    createdAt: new Date(),
  } } as never);

  await Bun.write(OUT, JSON.stringify({
    directive: "DIR-COUNCIL-VERIFY-2026-12-25",
    step: "گام ۳-ب — تاریخ ثبت ملکتون از site_created_at (شمسی)",
    at: new Date().toISOString(),
    result: { filled, noRaw, noParse, coverage: `${withDate}/${total}` },
    samples,
  }, null, 2));

  console.log(`نتیجه: filled=${filled} · noRaw=${noRaw} · noParse=${noParse}`);
  console.log(`پوشش تاریخ ثبت ملکتون: ${withDate}/${total}`);
  for (const s of samples) console.log(`  نمونه: ${s.code} «${s.raw}» → ${s.result}`);
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
