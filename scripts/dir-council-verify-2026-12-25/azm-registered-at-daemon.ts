#!/usr/bin/env bun
/**
 * DIR-COUNCIL-VERIFY-2026-12-25 · گام ۳-د — ثبت واقعی «تاریخ ثبت» آگهی‌های آذرملک (M1)
 * ---------------------------------------------------------------------------
 * ریشه: فهرست v1 آذرملک (estate/getList) تاریخ ندارد؛ همهٔ ۲۳۲۴ ردیف بی‌تاریخ‌اند.
 * منبع واقعی: اندپوینت عمومی جزئیات estate/get?id={uuid} → createdAt (شاهد زنده:
 * کاوش گام اول). این دیمن هر ردیف بی‌تاریخ را با تأخیر قانون ۱۳ (۱٫۵ث) می‌خواند
 * و createdAt واقعی را می‌نویسد — ازسرپذیر (اجرای مجدد فقط ردیف‌های مانده را می‌خواند).
 * اجرا: bun --smol run scripts/dir-council-verify-2026-12-25/azm-registered-at-daemon.ts
 * (یا در پس‌زمینه: nohup bun --smol run ... > download/DIR-COUNCIL-VERIFY-2026-12-25/azm-daemon.log 2>&1 &)
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const BASE = "https://api.azarmelk.com";
const OUT = "download/DIR-COUNCIL-VERIFY-2026-12-25/azm-registered-at-progress.json";
const DELAY_MS = Number(process.env.AZM_DELAY_MS ?? 1_500); // قانون ۱۳
const BATCH_AUDIT = 50;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchDetail(id: string) {
  const res = await fetch(`${BASE}/api/v1/client/estate/get?id=${id}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
  });
  if (res.status !== 200) return { status: res.status, data: null as Record<string, unknown> | null };
  const j = (await res.json()) as Record<string, unknown>;
  return { status: res.status, data: (j.data ?? null) as Record<string, unknown> | null };
}

async function main() {
  console.log("═══ گام ۳-د — دیمن تاریخ ثبت آذرملک (estate/get عمومی) ═══");
  const t0 = Date.now();
  const rows = await db.propertyRecord.findMany({
    where: { tenantId: "azarmelk", createdAt: null },
    select: { id: true, propertyCode: true },
  } as never) as Array<{ id: string; propertyCode: string }>;
  const total = await db.propertyRecord.count({ where: { tenantId: "azarmelk" } } as never) as number;
  console.log(`ردیف‌های بی‌تاریخ آذرملک: ${rows.length} (کل ${total})`);

  let filled = 0, httpError = 0, noDate = 0, done = 0;
  for (const r of rows) {
    done++;
    try {
      const { status, data } = await fetchDetail(r.id);
      if (status !== 200 || !data) { httpError++; }
      else {
        const raw = typeof data.createdAt === "string" ? data.createdAt : null;
        if (raw) {
          const d = new Date(raw);
          if (!Number.isNaN(d.getTime())) {
            await db.propertyRecord.update({ where: { id: r.id }, data: { createdAt: d, updatedAt: new Date() } as never });
            filled++;
          } else noDate++;
        } else noDate++;
      }
    } catch {
      httpError++;
    }
    if (done % 25 === 0) {
      const withDate = await db.propertyRecord.count({ where: { tenantId: "azarmelk", createdAt: { not: null } } } as never) as number;
      await Bun.write(OUT, JSON.stringify({
        directive: "DIR-COUNCIL-VERIFY-2026-12-25", step: "گام ۳-د — آذرملک",
        at: new Date().toISOString(),
        progress: `${done}/${rows.length}`,
        filled, httpError, noDate,
        coverage: `${withDate}/${total}`,
        elapsedMin: Math.round((Date.now() - t0) / 60000),
      }, null, 2));
      console.log(`  ${done}/${rows.length} · filled=${filled} · coverage=${withDate}/${total}`);
    }
    if (done % BATCH_AUDIT === 0) {
      await db.auditLog.create({ data: {
        action: "AZM_DATE_BACKFILL",
        actor: "GLM",
        detail: `DIR-COUNCIL-VERIFY-2026-12-25 گام ۳-د — progress=${done}/${rows.length} · filled=${filled} · httpError=${httpError} · noDate=${noDate}`,
        createdAt: new Date(),
      } } as never).catch(() => {});
    }
    await sleep(DELAY_MS);
  }

  const withDate = await db.propertyRecord.count({ where: { tenantId: "azarmelk", createdAt: { not: null } } } as never) as number;
  await db.auditLog.create({ data: {
    action: "AZM_DATE_BACKFILL",
    actor: "GLM",
    detail: `DIR-COUNCIL-VERIFY-2026-12-25 گام ۳-د FINAL — filled=${filled} · httpError=${httpError} · noDate=${noDate} · coverage=${withDate}/${total}`,
    createdAt: new Date(),
  } } as never);
  await Bun.write(OUT, JSON.stringify({
    directive: "DIR-COUNCIL-VERIFY-2026-12-25", step: "گام ۳-د — آذرملک (پایان)",
    at: new Date().toISOString(),
    result: { filled, httpError, noDate, coverage: `${withDate}/${total}` },
    elapsedMin: Math.round((Date.now() - t0) / 60000),
  }, null, 2));
  console.log(`═══ نتیجه: filled=${filled} · httpError=${httpError} · noDate=${noDate} · پوشش=${withDate}/${total}`);
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
