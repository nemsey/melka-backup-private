/**
 * GET  /api/crm/departments/owner-extraction — وضعیت Worker استخراج (job states + پوشش مالک)
 * POST /api/crm/departments/owner-extraction — اجرای Worker پس‌زمینه (قانون ۹ — صفر-قطعی)
 * ---------------------------------------------------------------------------
 * PN-084 (DIR-OWNER-EXTRACTION-SUPREME · «دستور ۴»):
 * «بدون توقف: پس از پیاده‌سازی کد، اسکریپت bun run scripts/run-department-extraction.ts
 * را اجرا کنید» + قانون ۹: «این فرآیند استخراج نباید باعث کندی یا قطعی سرور اصلی
 * (ملکا) شود — آن را در Worker جداگانه (Background Job) اجرا کنید».
 *
 * POST = spawn مستقلِ scripts/run-department-extraction.ts (bun · detached · unref)
 * با اعتبارنامه از خزانهٔ DepartmentCredential (دستور ۱) — سرور اصلی مسدود نمی‌شود؛
 * وضعیت پیشرفت از SyncJobState (dept-extract-*) خوانده می‌شود.
 * بی‌اعتبارنامه = صادقانه auth_required — عدد جعل نمی‌شود (قانون ۱۶).
 */

import { NextRequest } from "next/server";
import { spawn } from "child_process";
import { join } from "path";
import { MelkApiError } from "@/lib/melk-api/types";
import { errorResponse, requireRole } from "@/lib/auth/guard";
import { audit } from "@/lib/auth/session";
import { readOwnerCoverage } from "@/lib/integrations/jahat/owner-registry";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";

/** P2-03 — روت‌ها هرگز import مستقیم @/lib/db ندارند (الگوی db تنبل) */
async function getDb(): Promise<import("@prisma/client").PrismaClient> {
  const mod = (await import("@/lib/db")) as { db: import("@prisma/client").PrismaClient };
  return mod.db;
}

/** GET — وضعیت Worker هر دپارتمان (SyncJobState dept-extract-*) + پوشش مالک زنده */
export async function GET(request: NextRequest) {
  const role = await requireRole(request, "OWNER", "GET /api/crm/departments/owner-extraction");
  if (role instanceof MelkApiError) return errorResponse(role);
  try {
    const db = await getDb();
    const coverage = await readOwnerCoverage(db);
    const { JobStateService } = await import("@/lib/melk-api/job-state");
    const jobs = new JobStateService(db);
    const runs: Array<{ key: string; fa: string; status: string | null; updatedAt: string | null; detail: Record<string, unknown> | null }> = [];
    for (const c of coverage) {
      const st = await jobs.get(`dept-extract-${c.key}`).catch(() => null);
      runs.push({ key: c.key, fa: c.fa, status: st?.status ?? null, updatedAt: st?.updatedAt ?? null, detail: st?.detail ?? null });
    }
    return Response.json({ ok: true, coverage, runs });
  } catch {
    return errorResponse(new MelkApiError("UNKNOWN", "خطا در خواندن وضعیت Worker استخراج مالک.", 500, false));
  }
}

/** POST — اجرای Worker پس‌زمینه (spawn مستقل · detached · unref — قانون ۹) */
export async function POST(request: NextRequest) {
  const role = await requireRole(request, "OWNER", "POST /api/crm/departments/owner-extraction");
  if (role instanceof MelkApiError) return errorResponse(role);
  const guard = role.ctx;
  try {
    const db = await getDb();
    const body = (await request.json().catch(() => ({}))) as { department?: string };
    const department = typeof body.department === "string" && body.department !== "" ? body.department : "all";
    if (department !== "all" && !getJahatDepartment(department)) {
      return errorResponse(
        new MelkApiError("UNKNOWN", "دپارتمان نامعتبر است — مقدارهای مجاز: kalanshahr | royalmelk | azarmelk | all", 400, false),
      );
    }

    // قانون ۹ — Worker جداگانه: فرآیند مستقل bun، detached و unref؛ سرور اصلی آزاد می‌ماند
    const script = join(process.cwd(), "scripts", "run-department-extraction.ts");
    const args = ["run", script, "--department", department];
    const child = spawn("bun", args, {
      cwd: process.cwd(),
      detached: true,
      stdio: "ignore",
      env: { ...process.env, NODE_ENV: process.env.NODE_ENV ?? "production" },
    });
    child.unref();
    const pid = child.pid ?? null;

    await audit("OWNER_EXTRACTION_WORKER_START", guard.personnelCode, JSON.stringify({ department, pid }));
    return Response.json({
      ok: true,
      started: true,
      department,
      pid,
      message: `Worker استخراج مالک ${department === "all" ? "سه دپارتمان" : getJahatDepartment(department)?.fa} در پس‌زمینه آغاز شد — پیشرفت از وضعیت کار (dept-extract-*) دنبال می‌شود.`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "خطا در آغاز Worker استخراج.";
    return errorResponse(new MelkApiError("UNKNOWN", msg, 500, false));
  }
}
