#!/usr/bin/env bun
/**
 * DIR-ASH-SENSITIVE-EXTRACT-001 · گام سوم-ج — غنی‌سازی افزودهٔ صفحات جزئیات ASH
 * ------------------------------------------------------------------------
 * خزش بازخوردنی صفحات جزئیات عمومی ۴٬۷۷۷ آگهی آشیانه (اتاق/طبقه/سال ساخت روی
 * ستون‌های واقعی + سند/سازه/سکونت/گرمایش/GPS/قیمت کارشناسی در detailsJson):
 *   · قانون ۱۳: تأخیر ۱٫۵s بین صفحات — ترتیبی، بدون موازی‌سازی
 *   · قانون ۴: وصلهٔ غیرتهی (null روی پر نمی‌نشیند)
 *   · قانون ۲۰: هر صفحه AuditLog (endpoint:status:row_count:duration_ms)
 *   · قانون ۱۶: صفر جعل — خطای صفحه = شمارش صادقانه
 * پیشرفت: download/DIR-ASH-SENSITIVE-EXTRACT-001/enrich-progress.json (بازخوردنی)
 */
import { db } from "../../src/lib/db";
import { enrichAshyanehDetails } from "../../src/lib/integrations/ashyaneh/ashyaneh-public-site";
import { audit } from "../../src/lib/auth/session";

const PROGRESS_PATH = "/home/z/my-project/download/DIR-ASH-SENSITIVE-EXTRACT-001/enrich-progress.json";
const BATCH = 100;

async function main() {
  const progress = {
    decree: "DIR-ASH-SENSITIVE-EXTRACT-001",
    stage: "detail-enrichment",
    startedAt: new Date().toISOString(),
    batches: 0,
    scanned: 0,
    patched: 0,
    failed: 0,
    lastBatchAt: null as string | null,
    errors: [] as string[],
    done: false,
  };
  await Bun.write(PROGRESS_PATH, JSON.stringify(progress, null, 2));

  for (;;) {
    const r = await enrichAshyanehDetails(null, {
      batchLimit: BATCH,
      audit: (line) => {
        void audit("ASH_DETAIL_ENRICH", "system:ash-enrich", `${line.endpoint}:${line.status}:${line.row_count}:${line.duration_ms}`).catch(() => undefined);
      },
    });
    progress.batches += 1;
    progress.scanned += r.scanned;
    progress.patched += r.patched;
    progress.failed += r.failed;
    progress.lastBatchAt = new Date().toISOString();
    if (r.errors.length > 0) progress.errors.push(...r.errors.slice(0, 5));
    await Bun.write(PROGRESS_PATH, JSON.stringify(progress, null, 2));
    console.log(`batch ${progress.batches}: scanned=${r.scanned} patched=${r.patched} failed=${r.failed} (total scanned=${progress.scanned})`);
    if (r.done || r.scanned === 0) {
      progress.done = true;
      break;
    }
  }
  await Bun.write(PROGRESS_PATH, JSON.stringify(progress, null, 2));
  console.log(`✓ غنی‌سازی کامل — scanned=${progress.scanned} patched=${progress.patched} failed=${progress.failed}`);
}

main().catch(async (e) => {
  console.error("ENRICH-DAEMON-FAILED:", e);
  const p = JSON.parse(await Bun.file(PROGRESS_PATH).text());
  p.fatalError = e instanceof Error ? e.message : String(e);
  await Bun.write(PROGRESS_PATH, JSON.stringify(p, null, 2));
  process.exit(1);
});
