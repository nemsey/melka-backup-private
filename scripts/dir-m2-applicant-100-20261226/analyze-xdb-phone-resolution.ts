#!/usr/bin/env bun
/**
 * analyze-xdb-phone-resolution.ts — DIR-M2-APPLICANT-100-20261226 · پروب ۳ (آفلاین)
 * ---------------------------------------------------------------------------
 * «کشف طلایی» بین‌دپارتمانی: متقاضیِ بدون-موبایل در کل اکوسیستم دادهٔ ملکا
 * (M2 تبریز ۲۶k + آذرملک + M4 کارشناسان + مالکان M1 + متقاضیان RLM/MKT)
 * جستجو می‌شود — هر جا نام+موبایل همان شخص باشد، موبایل متقاضی کامل می‌شود.
 * نام‌گذاری تطبیق: نرمال‌سازی فارسی (ی/ک/نیم‌فاصله/فاصله‌ها) + حذف لقب‌ها.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

/** نرمال‌سازی نام فارسی — هم‌ارز mktContactKey ولی سخت‌گیرانه‌تر */
function normName(s: string): string {
  return s
    .replace(/[\u200c\u200f\u200e]/g, " ")
    .replace(/[ي]/g, "ی").replace(/[ك]/g, "ک")
    .replace(/[أإآ]/g, "ا")
    .replace(/[ؤ]/g, "و")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** حذف لقب‌ها — «آقای/اقای/آقا/خانم/خانوم/دکتر/مهندس/مشاور» از ابتدای نام */
const HONORIFICS = ["آقای", "اقای", "آقا", "خانم", "خانوم", "خانومه", "دکتر", "دکتور", "مهندس", "مشاور", "سرکار"];
function stripHonorific(s: string): string {
  let out = normName(s);
  for (const h of HONORIFICS) {
    const hn = normName(h);
    if (out.startsWith(hn + " ")) { out = out.slice(hn.length + 1); break; }
  }
  return out.trim();
}

function isIranMobile(v: unknown): v is string {
  return typeof v === "string" && /^09\d{9}$/.test(v.replace(/\D/g, "").replace(/^98(?=9\d{9}$)/, "0") || "") || false;
}
function cleanMobile(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const d = v.replace(/\D/g, "").replace(/^98(?=9\d{9}$)/, "0").replace(/^0*(?=9\d{9}$)/, "0");
  return /^09\d{9}$/.test(d) ? d : null;
}

async function main() {
  // ═══ ۱) ساخت نمای نام→موبایل از کل اکوسیستم ═══
  const phoneByName = new Map<string, Set<string>>();
  const addEntry = (name: unknown, mobile: unknown) => {
    const mob = cleanMobile(mobile);
    const nm = typeof name === "string" ? name.trim() : "";
    if (!mob || !nm || nm.length < 3) return;
    const key = stripHonorific(nm);
    if (!key) return;
    if (!phoneByName.has(key)) phoneByName.set(key, new Set());
    phoneByName.get(key)!.add(mob);
  };

  // M2 تبریز (متقاضیان با نام+موبایل)
  const mtbReqs = await db.requestRecord.findMany({
    where: { source: "arm", customerName: { not: null }, customerMobile: { not: null } },
    select: { customerName: true, customerMobile: true },
  }).catch(() => []);
  for (const r of mtbReqs) addEntry(r.customerName, r.customerMobile);

  // M2 آذرملک + RLM + MKT (نام+موبایل)
  const otherReqs = await db.requestRecord.findMany({
    where: { source: { in: ["azarmelk", "royalmelk", "melketun", "melketun-website-public"] }, customerName: { not: null }, customerMobile: { not: null } },
    select: { customerName: true, customerMobile: true },
  }).catch(() => []);
  for (const r of otherReqs) addEntry(r.customerName, r.customerMobile);

  // M4 کارشناسان همه دپارتمان‌ها
  const experts = await db.expertProfile.findMany({
    where: { fullName: { not: null }, mobile: { not: null } },
    select: { fullName: true, mobile: true },
  }).catch(() => []);
  for (const r of experts) addEntry(r.fullName, r.mobile);

  // مالکان M1 همه دپارتمان‌ها
  const owners = await db.propertyRecord.findMany({
    where: { rawOwnerName: { not: null }, rawOwnerMobile: { not: null } },
    select: { rawOwnerName: true, rawOwnerMobile: true },
  }).catch(() => []);
  for (const r of owners) addEntry(r.rawOwnerName, r.rawOwnerMobile);

  console.log(`نمای نام→موبایل: ${phoneByName.size} کلید یکتا (از ${mtbReqs.length + otherReqs.length + experts.length + owners.length} ردیف منبع)`);
  const multi = [...phoneByName.entries()].filter(([, v]) => v.size > 1).length;
  console.log(`کلیدهای چند-موبایلی (ابهام): ${multi}`);

  // ═══ ۲) آزمون هر دپارتمان هدف ═══
  for (const [source, label] of [["kalanshahr", "KSH"], ["royalmelk", "RLM"], ["melketun", "MKT"]] as const) {
    const rows = await db.requestRecord.findMany({
      where: { source, customerName: { not: null }, customerMobile: null },
      select: { requestCode: true, customerName: true },
    });
    let resolvedUnique = 0, resolvedAmbiguous = 0, unresolved = 0;
    const samples: string[] = [];
    const unres: string[] = [];
    for (const row of rows) {
      const key = stripHonorific(row.customerName!);
      const phones = phoneByName.get(key);
      if (!phones || phones.size === 0) { unresolved++; if (unres.length < 8) unres.push(row.customerName!); continue; }
      if (phones.size === 1) { resolvedUnique++; if (samples.length < 8) samples.push(`${row.customerName} → ${[...phones][0]}`); }
      else resolvedAmbiguous++;
    }
    console.log(`\n═══ ${label} (${source}) — متقاضی‌های بدون موبایل: ${rows.length}`);
    console.log(`  تیز‌حل‌شده (یک موبایل یکتا): ${resolvedUnique} (${(100 * resolvedUnique / Math.max(rows.length, 1)).toFixed(1)}%)`);
    console.log(`  مبهم (چند موبایل): ${resolvedAmbiguous}`);
    console.log(`  بی‌حل: ${unresolved}`);
    console.log(`  نمونه: ${samples.slice(0, 5).join(" · ")}`);
    console.log(`  بی‌حل‌ها: ${unres.slice(0, 6).join(" · ")}`);
  }
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
