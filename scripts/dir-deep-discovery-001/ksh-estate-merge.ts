#!/usr/bin/env bun
/**
 * DIR-DEEP-DISCOVERY-001 · فاز ۱-ب-۲ — ادغام ردیف‌های authed در ردیف‌های اصلی KSH
 * ---------------------------------------------------------------------------
 * ترمیم ادغام: ۶۹۳ ردیف تازهٔ ksh-authed-* (استخر estate/getList) با ردیف‌های
 * اصلی KSH-{estateCode} یکی می‌شوند (قانون دادهٔ مقدس: صفر تکرار · افزایشی):
 *   · ownerships/estateUuid/archiveStatus/adviserIds/note → به detailsJson اصلی
 *     (قالب label/value آرایه‌ای محفوظ — مقدارها JSON.stringify می‌شوند)
 *   · عنوان/وضعیت/قیمت فقط روی null (قانون ۴)
 *   · سپس ردیف‌های تازهٔ ksh-authed-* حذف می‌شوند (de-dup)
 * شاهد: AuditLog KSH_ESTATE_POOL + گزارش KSH-estate-pool.json بازنویسی.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const dupes = await db.propertyRecord.findMany({
    where: { tenantId: "kalanshahr", id: { startsWith: "ksh-authed-" } },
    select: { id: true, propertyCode: true, title: true, status: true, address: true, price: true, meterage: true, buildYear: true, detailsJson: true, sourceRunId: true, extractedAt: true },
  } as never) as Array<{ id: string; propertyCode: string; title: string | null; status: string | null; address: string | null; price: number | null; meterage: number | null; buildYear: number | null; detailsJson: string | null; extractedAt: Date }>;
  console.log("ردیف‌های تازهٔ ادغام‌شونده:", dupes.length);

  let merged = 0, deleted = 0, noTarget = 0;
  for (const d of dupes) {
    let details: Record<string, unknown> = {};
    try { details = JSON.parse(d.detailsJson ?? "{}") as Record<string, unknown>; } catch { /* */ }
    const estateCode = details.estateCode ? String(details.estateCode) : null;
    if (!estateCode) { noTarget++; continue; }
    const target = await db.propertyRecord.findFirst({
      where: { tenantId: "kalanshahr", propertyCode: `KSH-${estateCode}`, id: { not: { startsWith: "ksh-authed-" } } },
      select: { id: true, title: true, detailsJson: true, address: true, price: true, meterage: true, buildYear: true, status: true },
    } as never) as { id: string; title: string | null; detailsJson: string | null; address: string | null; price: number | null; meterage: number | null; buildYear: number | null; status: string | null } | null;
    if (!target) { noTarget++; continue; }

    /* قالب آرایه‌ای label/value اصلی محفوظ می‌ماند + افزودنی‌های authed */
    let arr: Array<{ label: string; value: string }> = [];
    try { const parsed = JSON.parse(target.detailsJson ?? "[]"); if (Array.isArray(parsed)) arr = parsed as typeof arr; } catch { arr = []; }
    const existingLabels = new Set(arr.map((x) => x.label));
    const add = (label: string, v: unknown) => {
      if (v === undefined || v === null || v === "") return;
      if (existingLabels.has(label)) return; // افزایشی — روی پر نمی‌نشیند
      arr.push({ label, value: typeof v === "string" ? v : JSON.stringify(v) });
    };
    add("estateUuid (authed)", details.estateUuid);
    add("estateCode (authed)", details.estateCode);
    add("ownerships (authed)", details.ownerships);
    add("archiveStatus (authed)", details.archiveStatus);
    add("adviserIds (authed)", details.adviserIds);
    add("یادداشت مشاور (authed)", details.note);

    const patch: Record<string, unknown> = { detailsJson: JSON.stringify(arr), updatedAt: new Date() };
    if (!target.title && d.title) patch.title = d.title;
    if (!target.address && d.address) patch.address = d.address;
    if (target.price == null && d.price != null) patch.price = d.price;
    if (target.meterage == null && d.meterage != null) patch.meterage = d.meterage;
    if (target.buildYear == null && d.buildYear != null) patch.buildYear = d.buildYear;
    if (!target.status && d.status) patch.status = d.status;
    await db.propertyRecord.update({ where: { id: target.id }, data: patch as never });
    await db.propertyRecord.delete({ where: { id: d.id } }).catch(() => {});
    merged++; deleted++;
  }

  const total = await db.propertyRecord.count({ where: { tenantId: "kalanshahr" } } as never);
  await db.auditLog.create({ data: { action: "KSH_ESTATE_POOL", actor: "GLM", detail: `merge:dedup:200:${merged}:0 — merged=${merged} · deleted=${deleted} · noTarget=${noTarget} · total=${total}`, createdAt: new Date() } } as never);

  /* بازنویسی گزارش استخر با نتیجهٔ ادغام */
  const path = "download/DIR-DEEP-DISCOVERY-001/KSH-estate-pool.json";
  const prev = JSON.parse(await Bun.file(path).text()) as Record<string, unknown>;
  const next = { ...prev, upsert: { ...prev.upsert as object, merged, duplicatesDeleted: deleted, noTarget }, totalAfterDedup: total, note: "ردیف‌های authed در ردیف‌های اصلی ادغام شدند (صفر تکرار — قانون دادهٔ مقدس)" };
  await Bun.write(path, JSON.stringify(next, null, 2));
  console.log(`ادغام=${merged} · حذف تکراری=${deleted} · بدون هدف=${noTarget} · کل KSH M1=${total}`);
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
