/**
 * GET /api/crm/departments/status — وضعیت سینک دپارتمان‌های اکوسیستم
 * POST /api/crm/departments/sync — اجرای سینک (فقط OWNER)
 * ---------------------------------------------------------------------------
 * DIR-ECOSYSTEM-FINAL-ORCHESTRATOR: گره‌ها = رجیستری دینامیک
 * (MTB ملک تبریز + KSH/RLM/AZM جهات + MKT ملکتون + دپارتمان‌های آیندهٔ ثبت‌شده در
 * DepartmentRegistry). GET: شمار رکورد M1/M4/M2 هر گره + آخرین وضعیت سینک
 * (SyncJobState dept-*). POST: { department?: "tabriz|kalanshahr|royalmelk|azarmelk|melketun|all" }
 *   · tabriz → چرخهٔ کشف گرهٔ ملک تبریز (واکشی/تزریق سشن مادر ARM/PM + شکار M1/M2)
 *   · melketun → سینک کامل ملکتون (M1 filings + M2 potentials + M4 specialists — DIR-MKT-EXPAND-002)
 *   · all → سینک عمومی جهات + حلقهٔ دینامیک رجیستری (هر گرهٔ فعالِ موقل)
 *   · قفل بین‌فرایندی update:dept:<key> · وضعیت SyncJobState · قانون ۱۹/۲۰ در سطح ردیف.
 */

import { NextRequest } from "next/server";
import { MelkApiError } from "@/lib/melk-api/types";
import { errorResponse, requireRole } from "@/lib/auth/guard";
import { audit } from "@/lib/auth/session";
import { readJahatDepartmentsStatus, syncJahatDepartment, syncAllJahatDepartments } from "@/lib/integrations/jahat/sync";
import { readJahatDiscoveryStatus } from "@/lib/integrations/jahat/owner-discovery";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";

/** P2-03 — روت‌ها هرگز import مستقیم @/lib/db ندارند (الگوی db تنبل) */
async function getDb(): Promise<import("@prisma/client").PrismaClient> {
  const mod = (await import("@/lib/db")) as { db: import("@prisma/client").PrismaClient };
  return mod.db;
}

export async function GET(request: NextRequest) {
  const role = await requireRole(request, "OWNER", "GET /api/crm/departments/status");
  if (role instanceof MelkApiError) return errorResponse(role);
  try {
    const db = await getDb();
    const [departments, discovery] = await Promise.all([
      readJahatDepartmentsStatus(db),
      // DIR-SYNERGY-MASTER (فاز دوم/۲) — وضعیت موتور یکپارچه‌سازی (کشف مالک/متقاضی)
      readJahatDiscoveryStatus(db),
    ]);
    return Response.json({ ok: true, departments, discovery });
  } catch {
    return errorResponse(new MelkApiError("UNKNOWN", "خطا در خواندن وضعیت دپارتمان‌ها.", 500, false));
  }
}

export async function POST(request: NextRequest) {
  const role = await requireRole(request, "OWNER", "POST /api/crm/departments/sync");
  if (role instanceof MelkApiError) return errorResponse(role);
  const guard = role.ctx;

  try {
    const db = await getDb();
    let body: { department?: string; deepRows?: number } = {};
    try {
      body = (await request.json()) as typeof body;
    } catch {
      body = {};
    }
    const department = typeof body.department === "string" && body.department !== "" ? body.department : "all";
    const deepRows =
      typeof body.deepRows === "number" && Number.isFinite(body.deepRows) ? Math.floor(body.deepRows) : undefined;

    // ── DIR-ECOSYSTEM-FINAL-ORCHESTRATOR (دستور سوم) — گرهٔ ملک تبریز:
    // چرخهٔ کشف سشن مادر (واکشی از زنجیرهٔ ARM/PM مالک → خزانه → تزریق → شکار M1/M2)
    if (department === "tabriz") {
      const { runTabrizDiscovery } = await import("@/lib/integrations/jahat/tabriz-node");
      const stage = await runTabrizDiscovery(db, { source: "manual" });
      await audit("DEPARTMENTS_SYNC_RUN", guard.personnelCode, JSON.stringify({ dept: "tabriz", ran: stage.ran, state: stage.state, owners: stage.ownerPatched, requests: stage.requestWritten }));
      return Response.json({ ok: true, stages: [stage] });
    }

    // ── DIR-MKT-EXPAND-002 · گام سوم (نکتهٔ ۵) — سینک کامل ملکتون (MKT):
    // M1 filings (+مالک خصوصی) · M2 potentials · M4 specialists — یک فرمان.
    if (department === "melketun") {
      const { runMktSync } = await import("@/lib/integrations/melketun/mkt-connector");
      const stats = await runMktSync(db, { source: "manual" });
      await audit("DEPARTMENTS_SYNC_RUN", guard.personnelCode, JSON.stringify({ dept: "melketun", state: stats.state, m1: stats.listingsWritten, m2: stats.requestWritten, m4: stats.expertsWritten }));
      return Response.json({ ok: true, stages: [stats] });
    }

    // «all» = سینک عمومی جهات + حلقهٔ دینامیک رجیستری (رجیستری‌محور — بدون هاردکد)
    if (department === "all") {
      const stages = await syncAllJahatDepartments(db, { source: "manual", deepRows });
      // DIR-ECOSYSTEM-FINAL-ORCHESTRATOR — حلقهٔ رجیستری (MTB + جهات‌ها + آینده‌ها)
      const { runDepartmentsDiscoveryCycle } = await import("@/lib/integrations/jahat/orchestrator");
      const discoveryStages = await runDepartmentsDiscoveryCycle(db, { source: "manual", force: true });
      await audit("DEPARTMENTS_SYNC_RUN", guard.personnelCode, JSON.stringify({ discovery: discoveryStages.map((s) => ({ dept: s.department, ran: s.ran, state: s.state })) }));
      return Response.json({ ok: true, stages, discoveryStages });
    }

    const dept = getJahatDepartment(department);
    if (!dept) {
      return errorResponse(
        new MelkApiError("UNKNOWN", "دپارتمان نامعتبر است — مقدارهای مجاز: tabriz | kalanshahr | royalmelk | azarmelk | melketun | all", 400, false),
      );
    }
    const stage = await syncJahatDepartment(db, dept.key, { source: "manual", deepRows });
    if (!stage.ran) {
      // قفل زندهٔ دیگری (چرخهٔ Worker) — صادقانه، نه خطا (صفر اجرای موازی)
      return Response.json({
        ok: true,
        busy: true,
        message: `سینک ${dept.fa} همین حالا در پس‌زمینه در جریان است — این درخواست بی‌اثر ثبت نشد.`,
      });
    }
    await audit("DEPARTMENTS_SYNC_RUN", guard.personnelCode, JSON.stringify({ dept: stage.department, ran: stage.ran, total: stage.listings?.sourceTotal ?? 0 }));
    return Response.json({ ok: true, stages: [stage] });
  } catch (err) {
    if (err instanceof MelkApiError) return errorResponse(err);
    return errorResponse(new MelkApiError("UNKNOWN", "خطا در سینک دپارتمان‌ها.", 500, false));
  }
}
