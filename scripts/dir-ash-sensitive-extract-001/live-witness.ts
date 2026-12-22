#!/usr/bin/env bun
/**
 * DIR-ASH-SENSITIVE-EXTRACT-001 · شاهد زندهٔ صادقانه (گام سوم)
 * ---------------------------------------------------------------
 * اجرای زندهٔ چرخهٔ شاهکار ASH روی DB تولید:
 *   ۱) seed رجیستری (گرهٔ ASH به DepartmentRegistry اضافه می‌شود — idempotent)
 *   ۲) runAshSensitiveExtraction بدون اعتبارنامه → حکم صادقانهٔ auth_required (قانون ۱۶)
 *   ۳) وضعیت کارت ASH (readAshStatus) + شمارش‌های زندهٔ DB
 * خروجی: download/DIR-ASH-SENSITIVE-EXTRACT-001/live-witness.json
 */
import { db } from "../../src/lib/db";
import { ensureRegistrySeeded } from "../../src/lib/integrations/jahat/orchestrator";
import { runAshSensitiveExtraction, readAshStatus, ASH_SYNC_JOB_ID } from "../../src/lib/integrations/ashyaneh/ashyaneh-connector";

async function main() {
  const t0 = Date.now();
  const out: Record<string, unknown> = {
    decree: "DIR-ASH-SENSITIVE-EXTRACT-001",
    title: "شاهد زندهٔ چرخهٔ شاهکار ASH (بدون اعتبارنامه — صداقت قانون ۱۶)",
    at: new Date().toISOString(),
  };

  // ۱) seed رجیستری — گرهٔ ASH
  try {
    const seeded = await ensureRegistrySeeded(null);
    const rows = await db.departmentRegistry.findMany({ select: { code: true, baseUrl: true, connectorType: true, authMethod: true, isActive: true } });
    out.registrySeed = { ok: seeded, nodes: rows.map((r) => `${r.code}(${r.connectorType ?? "auto"}${r.isActive ? "" : " · inactive"})`) };
  } catch (e) {
    out.registrySeed = { ok: false, error: e instanceof Error ? e.message : String(e) };
  }

  // ۲) اجرای استخراج حساس — بدون اعتبارنامه → انتظار صادقانه: auth_required
  const stats = await runAshSensitiveExtraction(null, { source: "manual" });
  out.extractionRun = {
    state: stats.state,
    detail: stats.detail,
    ran: stats.ran,
    durationMs: stats.durationMs,
    ownerRowsSeen: stats.ownerRowsSeen,
    requestRowsSeen: stats.requestRowsSeen,
    expectation: "بدون اعتبارنامه در خزانه، حکم auth_required با راهنمای دقیق — عین الگوی صداقت DIR-SYNERGY-MASTER (قانون ۱۶: صفر جعل)",
  };

  // ۳) وضعیت کارت + شمارش‌های زنده
  const status = await readAshStatus(null);
  out.cardStatus = status;

  out.dbCounts = {
    m1Ash: await db.propertyRecord.count({ where: { tenantId: "ashyaneh" } }),
    m1AshWithOwner: await db.propertyRecord.count({ where: { tenantId: "ashyaneh", NOT: { rawOwnerName: null } } }),
    m1AshWithAddress: await db.propertyRecord.count({ where: { tenantId: "ashyaneh", NOT: { address: null } } }),
    m2Ash: await db.requestRecord.count({ where: { tenantId: "ashyaneh" } }),
    m4Ash: await db.expertProfile.count({ where: { tenantId: "ashyaneh" } }),
  };

  // ۴) شاهد JobState
  try {
    const job = await db.syncJobState.findUnique({ where: { jobId: ASH_SYNC_JOB_ID } });
    out.jobState = job ? { jobId: job.jobId, status: job.status, updatedAt: job.updatedAt?.toISOString() } : null;
  } catch {
    out.jobState = null;
  }

  out.totalMs = Date.now() - t0;
  const path = "/home/z/my-project/download/DIR-ASH-SENSITIVE-EXTRACT-001/live-witness.json";
  await Bun.write(path, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  console.log(`\n✓ شاهد در ${path} ثبت شد`);
}

main()
  .catch((e) => {
    console.error("FAILED:", e);
    process.exit(1);
  })
  .finally(() => {
    void db.$disconnect?.();
  });
