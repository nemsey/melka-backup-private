/**
 * GET /api/crm/departments/status — وضعیت سینک دپارتمان‌های جهات (PN-087)
 * POST /api/crm/departments/sync — اجرای سینک (فقط OWNER)
 * ---------------------------------------------------------------------------
 * سه دپارتمان: کلانشهر · رویال‌ملک · آذرملک (پلتفرم جهات — API عمومی اینترنت).
 * GET: شمار رکورد M1/M4 هر دپارتمان + آخرین وضعیت سینک (SyncJobState dept-*).
 * POST: { department?: "kalanshahr|royalmelk|azarmelk|all", deepRows?: number }
 *   → قفل بین‌فرایندی update:dept:<key> · وضعیت SyncJobState · قانون ۱۹/۲۰ در سطح ردیف.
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

    // «all» = هر سه دپارتمان ترتیبی؛ وشکست یکی بقیه را نمی‌شکند
    if (department === "all") {
      const stages = await syncAllJahatDepartments(db, { source: "manual", deepRows });
      await audit("DEPARTMENTS_SYNC_RUN", guard.personnelCode, JSON.stringify(stages.map((s) => ({ dept: s.department, ran: s.ran, total: s.listings?.sourceTotal ?? 0 }))));
      return Response.json({ ok: true, stages });
    }

    const dept = getJahatDepartment(department);
    if (!dept) {
      return errorResponse(
        new MelkApiError("UNKNOWN", "دپارتمان نامعتبر است — مقدارهای مجاز: kalanshahr | royalmelk | azarmelk | all", 400, false),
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
