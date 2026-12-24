#!/usr/bin/env bun
/**
 * DIR-DEEP-DISCOVERY-001 · فاز ۴-د — دیمن غنی‌سازی جزئیات MKT (آدرس + GPS)
 * ---------------------------------------------------------------------------
 * بازخوردنی و افزایشی (قانون دادهٔ مقدس: null روی پر نمی‌نشیند):
 *   · انتخاب ردیف‌های tenant=melketun که publicUrl دارند و آدرس یا GPS ندارند
 *   · GET صفحهٔ جزئیات (مسیر رلهٔ گوشی مالک) → Inertia props + HTML owner
 *   · وصلهٔ غیرتهی: address · detailsJson.lat/lng · realtor (ownerName/ownerMobile)
 *   · قانون ۱۳: ۲ث بین صفحات · قانون ۲۰: AuditLog هر صفحه (MKT_DETAIL_ENRICH)
 *   · فایل توقف: download/DIR-DEEP-DISCOVERY-001/STOP-mkt-enrich
 * اجرای مستمر پس از نشست (nohup) — پیشرفت از AuditLog/DB قابل پایش است.
 */
import { PrismaClient } from "@prisma/client";
import { extractInertiaProps, MKT_TENANT_ID, MKT_PUBLIC_BASE } from "../../src/lib/integrations/melketun/mkt-connector";
import { mktFetch } from "../../src/lib/integrations/melketun/mkt-relay-transport";
import { normalizePublicRow, extractOwnerFromHtml } from "../../src/lib/integrations/melketun/mkt-public-site";

const db = new PrismaClient();
const STOP_FILE = "download/DIR-DEEP-DISCOVERY-001/STOP-mkt-enrich";
const PROGRESS_FILE = "download/DIR-DEEP-DISCOVERY-001/mkt-enrich-progress.json";
const BATCH = 150;
const PAGE_DELAY_MS = 2000; // قانون ۱۳
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function audit(detail: string) {
  await db.auditLog.create({ data: { action: "MKT_DETAIL_ENRICH", actor: "GLM", detail, createdAt: new Date() } } as never).catch(() => {});
}

async function stopRequested(): Promise<boolean> {
  return await Bun.file(STOP_FILE).exists();
}

async function main() {
  let round = 0;
  for (;;) {
    if (await stopRequested()) { console.log("فایل توقف — خروج"); break; }
    round++;
    const rows = await db.propertyRecord.findMany({
      where: {
        tenantId: MKT_TENANT_ID,
        publicUrl: { not: null },
        OR: [{ address: null }, { detailsJson: { not: { contains: '"lat"' } } }],
      },
      select: { id: true, propertyCode: true, publicUrl: true, address: true, ownerName: true, ownerMobile: true, detailsJson: true },
      take: BATCH,
    } as never) as Array<{ id: string; propertyCode: string; publicUrl: string; address: string | null; ownerName: string | null; ownerMobile: string | null; detailsJson: string | null }>;
    if (rows.length === 0) { console.log("همهٔ ردیف‌های دارای URL غنی شدند — خروج"); break; }

    let patched = 0, failed = 0;
    for (const row of rows) {
      if (await stopRequested()) break;
      const url = `${MKT_PUBLIC_BASE}${row.publicUrl}`;
      const t0 = performance.now();
      const res = await mktFetch(url, { headers: { Accept: "text/html", "User-Agent": UA } });
      const ms = Math.round(performance.now() - t0);
      if (res.status !== 200) {
        failed++;
        await audit(`GET ${row.publicUrl}:${res.status}:0:${ms}ms · via=${res.via}`);
        await sleep(PAGE_DELAY_MS);
        continue;
      }
      const props = extractInertiaProps(res.text);
      const detail = props ? normalizePublicRow(props as unknown as Record<string, string>) : null;
      const owner = extractOwnerFromHtml(res.text);
      const patch: Record<string, unknown> = {};
      if (!row.address && detail?.address) patch.address = String(detail.address).trim();
      const details: Record<string, unknown> = (() => { try { return JSON.parse(row.detailsJson ?? "{}") as Record<string, unknown>; } catch { return {}; } })();
      if (details.lat == null && detail?.lat != null) details.lat = detail.lat;
      if (details.lng == null && detail?.lng != null) details.lng = detail.lng;
      if (details.gps == null && detail?.gps != null) details.gps = String(detail.gps);
      if (!row.ownerName && owner?.name) { patch.ownerName = owner.name; details.owner_kind = "کارشناس ثبت‌کننده (نه مالک واقعی)"; }
      if (!row.ownerMobile && owner?.mobile) patch.ownerMobile = String(owner.mobile).replace(/\D/g, "");
      if (!row.ownerName && detail?.ownerName) patch.ownerName = String(detail.ownerName).trim();
      if (!row.ownerMobile && detail?.ownerMobile) patch.ownerMobile = String(detail.ownerMobile).replace(/\D/g, "");
      if (Object.keys(details).length > 0) patch.detailsJson = JSON.stringify(details);
      if (Object.keys(patch).length > 0) {
        patch.updatedAt = new Date();
        await db.propertyRecord.update({ where: { id: row.id }, data: patch as never }).catch(() => { failed++; });
        patched++;
      }
      await audit(`GET ${row.publicUrl}:200:1:${ms}ms · via=${res.via} · patch=${Object.keys(patch).filter((k) => k !== "updatedAt").join("+") || "—"} · ${row.propertyCode}`);
      await sleep(PAGE_DELAY_MS);
    }

    /* شمارش پیشرفت */
    const total = await db.propertyRecord.count({ where: { tenantId: MKT_TENANT_ID } } as never);
    const withAddr = await db.propertyRecord.count({ where: { tenantId: MKT_TENANT_ID, address: { not: null } } } as never);
    const withLat = await db.propertyRecord.count({ where: { tenantId: MKT_TENANT_ID, detailsJson: { contains: '"lat"' } } } as never);
    const withUrl = await db.propertyRecord.count({ where: { tenantId: MKT_TENANT_ID, publicUrl: { not: null } } } as never);
    const progress = { at: new Date().toISOString(), round, batch: rows.length, patched, failed, total, withUrl, withAddr, withLat, remainingNoAddr: total - withAddr };
    await Bun.write(PROGRESS_FILE, JSON.stringify(progress, null, 2));
    console.log(`[round ${round}] ${rows.length} ردیف · patched=${patched} · failed=${failed} · آدرس=${withAddr}/${total} · lat=${withLat}/${total} · URLدار=${withUrl}`);
    if (failed >= rows.length) { console.log("همهٔ دسته شکست خورد — توقف (صداقت)"); break; }
    await sleep(5000);
  }
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
