/**
 * DIR-MKT-EXTRACT-GO-003 · فاز ۵ — استخراج نام متقاضی از عنوانِ رکوردهای موجود M2
 * ---------------------------------------------------------------------------
 * اجرا: bun scripts/mkt-extract-go/phase5-title-extract.ts [--apply]
 *
 * دامنه: رکوردهای درخواستِ موجودِ خودِ دیتابیس (tenantId=melketun) که
 *   customerName و rawCustomerName هر دو خالی‌اند و title دارند.
 * هیچ تماس شبکه‌ای — صرفاً پردازش داخلی (قانون ۱۶: صفر حدس، صفر جعل).
 *
 * برچسب هر استخراج (provenance مطابق PN-050):
 *   lastSyncedValue.customerName = {value, source:"title_extract", confidence:0.5, verified:false, at}
 *   lastModifiedBy="title_extract" · fieldChanges += {kind:"derive", confidence:0.5}
 *   customerNameNorm بازسازی می‌شود (فیلتر نام مشتری) — موبایل هرگز لمس نمی‌شود.
 *
 * قانون ۲۰: هر بچ در AuditLog → mkt-title-extract:batch:{n}:matched:{m}:duration:{d}ms
 */
import { PrismaClient } from "@prisma/client";
import {
  extractCustomerNameFromTitle,
  titleExtractChange,
  TITLE_EXTRACT_SOURCE,
  TITLE_EXTRACT_CONFIDENCE,
} from "../../src/lib/integrations/melketun/title-name-extract";
import { requestNormColumns } from "../../src/lib/search-norm";

const db = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const BATCH = 500;
const RUN_ID = `mkt-title-extract-${Date.now()}`;

interface SyncedValueMap {
  [field: string]: { value: unknown; source: string; confidence: number; at: string; verified?: boolean };
}

async function audit(action: string, detail: Record<string, unknown>) {
  try {
    await (db as unknown as { auditLog: { create: (x: unknown) => Promise<unknown> } }).auditLog.create({
      data: { action, actor: `glm:DIR-MKT-EXTRACT-GO-003/phase5:${RUN_ID}`, detail: JSON.stringify(detail), tenantId: "melketun" },
    });
  } catch { /* بهترین-تلاش */ }
}

async function main() {
  const t0 = Date.now();

  // ── پوشش «قبل» (عین ساختار coverage-before) ──
  const [m2MktTotal, beforeName, beforeMobile] = await Promise.all([
    db.requestRecord.count({ where: { tenantId: "melketun" } }),
    db.requestRecord.count({ where: { tenantId: "melketun", AND: [{ customerName: null }, { rawCustomerName: null }] } }),
    db.requestRecord.count({ where: { tenantId: "melketun", AND: [{ customerMobile: null }, { rawCustomerMobile: null }] } }),
  ]);
  console.log(`[PHASE5] MKT M2 total=${m2MktTotal} · بدون نام=${beforeName} · بدون موبایل=${beforeMobile}`);
  console.log(`[PHASE5] حالت: ${APPLY ? "APPLY (نوشتن)" : "DRY-RUN (فقط شمارش)"}`);

  // ── اسکن همهٔ کاندیداها ──
  const candidates = await db.requestRecord.findMany({
    where: { tenantId: "melketun", AND: [{ customerName: null }, { rawCustomerName: null }, { title: { not: null } }] },
    select: { id: true, requestCode: true, title: true, fieldChanges: true, lastSyncedValue: true },
    orderBy: { id: "asc" },
  });
  console.log(`[PHASE5] کاندیداهای دارای عنوان: ${candidates.length}`);

  const matched: Array<{ id: string; requestCode: string; name: string; pattern: string; title: string }> = [];
  for (const r of candidates) {
    const ex = extractCustomerNameFromTitle(r.title);
    if (ex) matched.push({ id: r.id, requestCode: r.requestCode ?? r.id, name: ex.name, pattern: ex.pattern, title: r.title ?? "" });
  }
  console.log(`[PHASE5] تطبیق الگوی سخت‌گیرانه: ${matched.length} از ${candidates.length}`);

  // نمونهٔ شفاف برای بازبینی مالک (حداکثر ۱۵)
  for (const m of matched.slice(0, 15)) {
    console.log(`  · ${m.requestCode} | الگو=${m.pattern} | «${m.title.slice(0, 70)}» → «${m.name}»`);
  }

  if (!APPLY) {
    console.log(`[PHASE5] DRY-RUN تمام شد — ${matched.length} نام قابل استخراج صادقانه (هیچ نوشته نشد).`);
    await audit("MKT_TITLE_EXTRACT_DRYRUN", { batch: "dry", matched: matched.length, candidates: candidates.length, durationMs: Date.now() - t0 });
    return;
  }

  // ── نوشتن افزایشی در بچ‌های ۵۰۰تایی ──
  let written = 0;
  const at = new Date().toISOString();
  for (let i = 0; i < matched.length; i += BATCH) {
    const bt = Date.now();
    const slice = matched.slice(i, i + BATCH);
    for (const m of slice) {
      // provenance: lastSyncedValue (merge) + fieldChanges (append · سقف ۱۰۰)
      let synced: SyncedValueMap = {};
      const raw = candidates.find((c) => c.id === m.id)?.lastSyncedValue;
      if (raw) { try { synced = JSON.parse(raw) as SyncedValueMap; } catch { synced = {}; } }
      synced.customerName = { value: m.name, source: TITLE_EXTRACT_SOURCE, confidence: TITLE_EXTRACT_CONFIDENCE, at, verified: false };

      let changes: unknown[] = [];
      const rawChanges = candidates.find((c) => c.id === m.id)?.fieldChanges;
      if (rawChanges) { try { const p = JSON.parse(rawChanges); if (Array.isArray(p)) changes = p; } catch { changes = []; } }
      changes.push(titleExtractChange(m.name, RUN_ID, at));
      if (changes.length > 100) changes = changes.slice(changes.length - 100);

      const norm = requestNormColumns({ customerName: m.name, customerMobile: null });

      await db.requestRecord.update({
        where: { id: m.id },
        data: {
          customerName: m.name,
          lastSyncedValue: JSON.stringify(synced),
          lastModifiedBy: TITLE_EXTRACT_SOURCE,
          lastModifiedAt: new Date(at),
          fieldChanges: JSON.stringify(changes),
          customerNameNorm: norm.customerNameNorm,
        },
      });
      written++;
    }
    await audit("MKT_TITLE_EXTRACT", {
      batch: Math.floor(i / BATCH) + 1,
      endpoint: "mkt-title-extract",
      matched: slice.length,
      durationMs: Date.now() - bt,
      pattern: "honorific|contact",
    });
    console.log(`[PHASE5] بچ ${Math.floor(i / BATCH) + 1}: ${slice.length} رکورد در ${Date.now() - bt}ms`);
  }

  // ── پوشش «بعد» ──
  const afterName = await db.requestRecord.count({ where: { tenantId: "melketun", AND: [{ customerName: null }, { rawCustomerName: null }] } });
  console.log(`[PHASE5] نوشته‌شده: ${written} · بدون نام: ${beforeName} → ${afterName} · مدت کل: ${Date.now() - t0}ms`);
  await audit("MKT_TITLE_EXTRACT_SUMMARY", { written, beforeEmptyName: beforeName, afterEmptyName: afterName, candidates: candidates.length, durationMs: Date.now() - t0 });
}

main()
  .catch((e) => { console.error("FAIL:", e); process.exit(1); })
  .finally(() => db.$disconnect());
