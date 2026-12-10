/**
 * GET  /api/crm/departments/request-extraction — وضعیت Worker کشف درخواست‌ها + پوشش متقاضی
 * POST /api/crm/departments/request-extraction — اجرای Worker پس‌زمینه (قانون ۹ — صفر-قطعی)
 * ---------------------------------------------------------------------------
 * DIR-M2-REQ-EXTRACT-001 (رابعاً · «شاهکار هوش مصنوعی» · دستور مالک «تغییرات کاشی‌ها/گام دوم»):
 * «کشف زنده درخواست‌های ثبت‌شده توسط کارشناسان دپارتمان‌های کلانشهر و رویال ملک و
 * آذرملک مخصوصاً ستون متقاضی (نام و شماره تماس متقاضی یا درخواست‌دهنده)».
 *
 * POST = spawn مستقلِ scripts/run-department-request-extraction.ts (bun · detached · unref)
 * با اعتبارنامه از خزانهٔ DepartmentCredential (AES-256) — سرور اصلی مسدود نمی‌شود؛
 * وضعیت پیشرفت از SyncJobState (dept-req-*) خوانده می‌شود.
 * بی‌اعتبارنامه = صادقانه auth_required — عدد جعل نمی‌شود (قانون ۱۶).
 */

import { NextRequest } from "next/server";
import { spawn } from "child_process";
import { join } from "path";
import { MelkApiError } from "@/lib/melk-api/types";
import { errorResponse, requireRole } from "@/lib/auth/guard";
import { audit } from "@/lib/auth/session";
import { readRequesterCoverage, deptRequestJobId } from "@/lib/integrations/jahat/request-extractor";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";

/** P2-03 — روت‌ها هرگز import مستقیم @/lib/db ندارند (الگوی db تنبل) */
async function getDb(): Promise<import("@prisma/client").PrismaClient> {
  const mod = (await import("@/lib/db")) as { db: import("@prisma/client").PrismaClient };
  return mod.db;
}

/** GET — وضعیت Worker هر دپارتمان (SyncJobState dept-req-*) + پوشش متقاضی/مناطق زنده */
export async function GET(request: NextRequest) {
  const role = await requireRole(request, "OWNER", "GET /api/crm/departments/request-extraction");
  if (role instanceof MelkApiError) return errorResponse(role);
  try {
    const db = await getDb();
    const coverage = await readRequesterCoverage(db);
    const { JobStateService } = await import("@/lib/melk-api/job-state");
    const jobs = new JobStateService(db);
    const runs: Array<{ key: string; fa: string; status: string | null; updatedAt: string | null; detail: Record<string, unknown> | null }> = [];
    for (const c of coverage) {
      const st = await jobs.get(deptRequestJobId(c.key)).catch(() => null);
      runs.push({ key: c.key, fa: c.fa, status: st?.status ?? null, updatedAt: st?.updatedAt ?? null, detail: st?.detail ?? null });
    }
    return Response.json({ ok: true, coverage, runs });
  } catch {
    return errorResponse(new MelkApiError("UNKNOWN", "خطا در خواندن وضعیت Worker کشف درخواست‌های دپارتمان‌ها.", 500, false));
  }
}

/** POST — اجرای Worker پس‌زمینه (spawn مستقل · detached · unref — قانون ۹) */
export async function POST(request: NextRequest) {
  const role = await requireRole(request, "OWNER", "POST /api/crm/departments/request-extraction");
  if (role instanceof MelkApiError) return errorResponse(role);
  const guard = role.ctx;
  try {
    const body = (await request.json().catch(() => ({}))) as { department?: string };
    const department = typeof body.department === "string" && body.department !== "" ? body.department : "all";
    if (department !== "all" && !getJahatDepartment(department)) {
      return errorResponse(
        new MelkApiError("UNKNOWN", "دپارتمان نامعتبر است — مقدارهای مجاز: kalanshahr | royalmelk | azarmelk | all", 400, false),
      );
    }

    // قانون ۹ — Worker جداگانه: فرآیند مستقل bun، detached و unref؛ سرور اصلی آزاد می‌ماند
    const script = join(process.cwd(), "scripts", "run-department-request-extraction.ts");
    const args = ["run", script, "--department", department];
    const child = spawn("bun", args, {
      cwd: process.cwd(),
      detached: true,
      stdio: "ignore",
      env: { ...process.env, NODE_ENV: process.env.NODE_ENV ?? "production" },
    });
    child.unref();
    const pid = child.pid ?? null;

    await audit("REQUEST_EXTRACTION_WORKER_START", guard.personnelCode, JSON.stringify({ department, pid }));
    return Response.json({
      ok: true,
      pid,
      message:
        "Worker کشف زندهٔ درخواست‌های دپارتمان‌ها آغاز شد (فرآیند مستقل — قانون ۹) — پیشرفت از وضعیت همین‌روت (dept-req-*) دنبال می‌شود؛ بی‌اعتبارنامه صادقانه auth_required گزارش می‌شود (قانون ۱۶).",
    });
  } catch {
    return errorResponse(new MelkApiError("UNKNOWN", "اجرای Worker کشف درخواست‌های دپارتمان‌ها ناموفق بود.", 500, false));
  }
}
