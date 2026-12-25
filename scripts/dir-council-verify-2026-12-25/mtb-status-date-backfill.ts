#!/usr/bin/env bun
/**
 * DIR-COUNCIL-VERIFY-2026-12-25 · گام ۳-ه — بک‌فیل «تاریخ وضعیت» آگهی‌های ملک تبریز
 * ---------------------------------------------------------------------------
 * ریشه: ۳٬۸۸۴ ردیف MTB دارای متن وضعیت ولی فاقد تاریخ وضعیت‌اند — منبع اصلیشان
 * فهرست عمومی (p6546-melk-public) بود که status[0].date ندارد؛ فهرست اهرم‌دار ARM
 * (properties/list · p6510) تاریخ وضعیت می‌دهد.
 * این اسکریپت صفحات properties/list را با توکن خزانهٔ ARM می‌خواند و
 * statusDate را فقط روی ردیف‌های فاقد تاریخ می‌نویسد (افزایشی — قانون دادهٔ مقدس).
 * اجرا: bun --smol run scripts/dir-council-verify-2026-12-25/mtb-status-date-backfill.ts
 */
import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/auth/crypto";
import { armCall } from "@/lib/melk-api/client";
import { getMelkApiConfig } from "@/lib/melk-api/config";
import { refreshArmTokenPairFromVault } from "@/lib/integrations/jahat/tabriz-node";
import { PrismaClient } from "@prisma/client";

const OUT = "download/DIR-COUNCIL-VERIFY-2026-12-25/mtb-status-date-backfill.json";
const SWEEP_PATH = "download/DIR-COUNCIL-VERIFY-2026-12-25/mtb-swept-pages.json";
/** صفحاتی که در اجراهای قبلی کامل جاروب شده‌اند — ازسرگیری بدون اسکن مجدد (رله کند است) */
async function loadSwept(): Promise<Set<number>> {
  try { return new Set(JSON.parse(await Bun.file(SWEEP_PATH).text()) as number[]); } catch { return new Set(); }
}
async function saveSwept(set: Set<number>): Promise<void> {
  await Bun.write(SWEEP_PATH, JSON.stringify([...set].sort((a, b) => a - b)));
}
const PAGE_SIZE = Number(process.env.MTB_PAGE_SIZE ?? 50);
const PAGE_DELAY_MS = 400; // مؤدب به مبدأ (عین سینک رسمی)

type ArmRow = { code?: string; propertyCode?: string; status?: Array<{ date?: string }> | null };

async function getArmToken(): Promise<string | null> {
  // تازه‌سازی زندهٔ زنجیره (میراث‌رسان) — سپس خواندن مستقیم خزانهٔ master
  const refreshed = await refreshArmTokenPairFromVault(db).catch(() => null);
  if (refreshed?.accessToken) return refreshed.accessToken;
  const vault = await (db as unknown as PrismaClient).armConnection?.findFirst?.({ where: { ownerKey: "master" } });
  if (vault?.tokenEnc) {
    const t = decryptSecret(vault.tokenEnc);
    if (t) return t;
  }
  const any = await (db as unknown as { armConnection: { findFirst: (a: unknown) => Promise<{ tokenEnc: string } | null> } }).armConnection.findFirst({ where: { status: "connected" }, orderBy: { updatedAt: "desc" } });
  return any?.tokenEnc ? decryptSecret(any.tokenEnc) : null;
}

async function main() {
  console.log("═══ گام ۳-ه — بک‌فیل تاریخ وضعیت ملک تبریز (properties/list اهرم‌دار) ═══");
  const token = await getArmToken();
  if (!token) { throw new Error("توکن ARM در دسترس نیست"); }
  const cfg = getMelkApiConfig();

  /* ۱) شمارش کل منبع */
  const first = await armCall<unknown>({
    path: "properties/list", baseUrl: cfg.armApiBase, token,
    query: { page: 1, limit: 1 }, timeoutMs: 30_000, maxRetries: 1,
  });
  const d0 = (first as { data?: Record<string, unknown> }).data ?? {};
  const total = Number(d0.count ?? (d0 as { meta?: { total?: number } }).meta?.total ?? 0);
  if (total <= 0) throw new Error(`مبدأ ARM بی‌پاسخ/خالی (count=${total}) — ازسرگیری بعدی`);
  const totalPages = Number(d0.totalPages ?? Math.ceil(total / PAGE_SIZE));
  console.log(`کل منبع: ${total} ردیف · صفحات: ${totalPages} (اندازهٔ صفحه ${PAGE_SIZE})`);

  /* ۲) ردیف‌های فاقد تاریخ وضعیت (نگاشت کد → رکورد) */
  const missing = await db.propertyRecord.findMany({
    where: { tenantId: "melk-tabriz", statusDate: null, status: { not: null } },
    select: { id: true, propertyCode: true },
  });
  const missingByCode = new Map(missing.map((m) => [m.propertyCode, m.id]));
  const swept = await loadSwept();
  console.log(`ردیف‌های فاقد تاریخ وضعیت (با متن وضعیت): ${missingByCode.size} · صفحات جاروب‌شدهٔ قبلی: ${swept.size}`);

  /* ۳) جاروی صفحات — وصلهٔ افزایشی */
  let patched = 0, seen = 0, pages = 0, withDateRows = 0, noDateInSource = 0;
  const samples: Array<{ code: string; date: string }> = [];
  // صفحات: مقاوم به خطای رله — هر صفحه دو تلاش، سپس پرش (دور بعدی همان‌جا را می‌گیرد)
  const pageMax = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  let consecutiveFail = 0;
  const failedPages: number[] = [];
  for (let page = 1; page <= pageMax + 2; page++) {
    if (swept.has(page)) continue; // ازسرگیری — این صفحه در اجرای قبلی کامل جاروب شد
    let res: unknown = null;
    let got = false;
    for (let attempt = 0; attempt < 2 && !got; attempt++) {
      res = await armCall<unknown>({
        path: "properties/list", baseUrl: cfg.armApiBase, token,
        query: { page, limit: PAGE_SIZE }, timeoutMs: 60_000, maxRetries: 0,
      }).catch(() => null);
      if (res) got = true;
      else await new Promise((r) => setTimeout(r, 3_000));
    }
    if (!res) { consecutiveFail++; failedPages.push(page); if (consecutiveFail >= 5) { console.log(`  پنج صفحهٔ پیاپی ناموفق — دور پایان یافت (صفحهٔ ${page})`); break; } continue; }
    consecutiveFail = 0;
    const dPage = ((res as { data?: Record<string, unknown> }).data ?? {}) as { list?: unknown };
    const rows = (dPage.list ?? []) as ArmRow[];
    if (!Array.isArray(rows) || rows.length === 0) break;
    swept.add(page);
    if (swept.size % 5 === 0) await saveSwept(swept);
    pages++;
    for (const row of rows) {
      seen++;
      const code = String(row.code ?? row.propertyCode ?? "");
      if (!code || !missingByCode.has(code)) continue;
      const st = Array.isArray(row.status) && row.status.length > 0 ? row.status[0] : null;
      const rawDate = st?.date;
      if (!rawDate) { noDateInSource++; continue; }
      const d = new Date(rawDate);
      if (Number.isNaN(d.getTime())) continue;
      await db.propertyRecord.update({ where: { id: missingByCode.get(code)! }, data: { statusDate: d, updatedAt: new Date() } as never });
      missingByCode.delete(code);
      patched++;
      if (samples.length < 5) samples.push({ code, date: d.toISOString().slice(0, 10) });
    }
    if (page % 5 === 0) console.log(`  صفحهٔ ${page}/${totalPages} · دیده‌شده ${seen} · وصله‌شده ${patched} · مانده ${missingByCode.size}`);
    await new Promise((r) => setTimeout(r, PAGE_DELAY_MS));
  }

  /* ۴) شمارش نهایی + شواهد */
  const [totalMtb, withDate] = await Promise.all([
    db.propertyRecord.count({ where: { tenantId: "melk-tabriz" } } as never),
    db.propertyRecord.count({ where: { tenantId: "melk-tabriz", statusDate: { not: null } } } as never),
  ]);
  await db.auditLog.create({ data: {
    action: "MTB_STATUS_DATE_BACKFILL",
    actor: "GLM",
    detail: `DIR-COUNCIL-VERIFY-2026-12-25 گام ۳-ه — pages=${pages} · seen=${seen} · patched=${patched} · noDateInSource=${noDateInSource} · remainingMissing=${missingByCode.size} · coverage=${withDate}/${totalMtb}`,
    createdAt: new Date(),
  } } as never);

  await Bun.write(OUT, JSON.stringify({
    directive: "DIR-COUNCIL-VERIFY-2026-12-25",
    step: "گام ۳-ه — تاریخ وضعیت ملک تبریز از properties/list اهرم‌دار ARM",
    at: new Date().toISOString(),
    result: { pages, seen, patched, noDateInSource, remainingMissing: missingByCode.size, failedPages, coverage: `${withDate}/${totalMtb}` },
    samples,
  }, null, 2));

  await saveSwept(swept);
  console.log(`═══ نتیجه: pages=${pages} · seen=${seen} · patched=${patched} · مانده=${missingByCode.size} · جاروب‌شده=${swept.size}`);
  console.log(`پوشش تاریخ وضعیت ملک تبریز: ${withDate}/${totalMtb}`);
  await db.$disconnect();
}

/* مبدأ ARM گاهی خاموش/کند است (شاهد زنده: پروب ۲۰۲۶-۱۲-۲۵) — ازسرگیری با
 * پس‌عزیمت: تا ۱۲ دورِ ۵دقیقه‌ای (≈۱ ساعت) — هر دور فقط ردیف‌های مانده را می‌خواند. */
const MAX_ROUNDS = Number(process.env.MTB_MAX_ROUNDS ?? 20);
const ROUND_GAP_MS = 3 * 60_000;
let round = 0;
async function runWithRetry() {
  for (;;) {
    round++;
    try {
      await main();
      return; // موفقیت کامل (یا خروج صریح)
    } catch (e) {
      console.error(`دور ${round}/${MAX_ROUNDS} خطا:`, e instanceof Error ? e.message.slice(0, 160) : e);
      if (round >= MAX_ROUNDS) {
        console.error("سقف دورها رسید — مبدأ همچنان بی‌پاسخ. اسکریپت ازسرپذیر است؛ با بازگشت مبدأ دوباره اجرا شود.");
        process.exit(3);
      }
      await new Promise((r) => setTimeout(r, ROUND_GAP_MS));
    }
  }
}
void runWithRetry();
