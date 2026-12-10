/**
 * GET  /api/crm/departments/owner-discovery — وضعیت کشف زندهٔ موبایل مالک (پوشش + آخرین اجرا)
 * POST /api/crm/departments/owner-discovery — اجرای کشف زندهٔ موبایل مالک (فقط OWNER)
 * ---------------------------------------------------------------------------
 * DIR-OWNER-MOBILE-001 (گام دوم · شاهکار — دستور مالک ۱۴۰۵/۰۹/۲۲):
 * «کشف زندهٔ موبایل مالک دپارتمان‌های کلانشهر و رویال‌ملک و آذرملک … اطلاعات مالک را
 * با نهایت دقت استخراج کن». مسیر کشف (شواهد زندهٔ Swagger + curl — download/DIR-OWNER-MOBILE-001):
 *   · v2 (کلانشهر/رویال‌ملک): ورود POST /api/v1/user/login → رجیستری
 *     /api/v1/user/owner/getList (Bearer) → نوشتن rawOwnerName+ownerMobile.
 *   · v1 (آذرملک): هدر authorization خام از پنل پلتفرم → /api/v1/admin/owner/getList.
 * اعتبارنامه فقط از بدنهٔ درخواست یا env — در هیچ جای DB ذخیره نمی‌شود.
 */

import { NextRequest } from "next/server";
import { MelkApiError } from "@/lib/melk-api/types";
import { errorResponse, requireRole } from "@/lib/auth/guard";
import { audit } from "@/lib/auth/session";
import {
  discoverAllJahatDepartmentOwners,
  discoverJahatDepartmentOwners,
  readOwnerCoverage,
  type JahatCredentials,
} from "@/lib/integrations/jahat/owner-discovery";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";

/** P2-03 — روت‌ها هرگز import مستقیم @/lib/db ندارند (الگوی db تنبل) */
async function getDb(): Promise<import("@prisma/client").PrismaClient> {
  const mod = (await import("@/lib/db")) as { db: import("@prisma/client").PrismaClient };
  return mod.db;
}

export async function GET(request: NextRequest) {
  const role = await requireRole(request, "OWNER", "GET /api/crm/departments/owner-discovery");
  if (role instanceof MelkApiError) return errorResponse(role);
  try {
    const db = await getDb();
    const coverage = await readOwnerCoverage(db);
    // آخرین اجرای کشف هر دپارتمان (SyncJobState «dept-owner-<key>»)
    const { JobStateService } = await import("@/lib/melk-api/job-state");
    const jobs = new JobStateService(db);
    const runs: Array<{
      key: string;
      fa: string;
      status: string | null;
      updatedAt: string | null;
      detail: Record<string, unknown> | null;
    }> = [];
    for (const c of coverage) {
      const st = await jobs.get(`dept-owner-${c.key}`).catch(() => null);
      runs.push({
        key: c.key,
        fa: c.fa,
        status: st?.status ?? null,
        updatedAt: st?.updatedAt ?? null,
        detail: st?.detail ?? null,
      });
    }
    return Response.json({ ok: true, coverage, runs });
  } catch {
    return errorResponse(new MelkApiError("UNKNOWN", "خطا در خواندن وضعیت کشف مالک دپارتمان‌ها.", 500, false));
  }
}

export async function POST(request: NextRequest) {
  const role = await requireRole(request, "OWNER", "POST /api/crm/departments/owner-discovery");
  if (role instanceof MelkApiError) return errorResponse(role);
  const guard = role.ctx;

  try {
    const db = await getDb();
    let body: {
      department?: string;
      credentials?: Partial<JahatCredentials> | Partial<Record<string, Partial<JahatCredentials>>>;
      maxPages?: number;
    } = {};
    try {
      body = (await request.json()) as typeof body;
    } catch {
      body = {};
    }
    const department = typeof body.department === "string" && body.department !== "" ? body.department : "all";
    const maxPages =
      typeof body.maxPages === "number" && Number.isFinite(body.maxPages) && body.maxPages > 0
        ? Math.min(Math.floor(body.maxPages), 100)
        : undefined;

    // اعتبارنامهٔ واحد (هر دپارتمان) یا نگاشت per-department
    const creds = body.credentials ?? null;
    const perDept = (key: string): Partial<JahatCredentials> | undefined => {
      if (creds && typeof creds === "object") {
        if (key in (creds as Record<string, unknown>)) {
          const v = (creds as Record<string, unknown>)[key];
          if (v && typeof v === "object") return v as Partial<JahatCredentials>;
        }
        // فرم واحد — phoneNumber/password/code/token
        const c = creds as Partial<JahatCredentials>;
        if (c.phoneNumber || c.password || c.code || c.token) return c;
      }
      return undefined;
    };

    if (department === "all") {
      const stages = await discoverAllJahatDepartmentOwners(db, {
        credentials: {
          kalanshahr: perDept("kalanshahr"),
          royalmelk: perDept("royalmelk"),
          azarmelk: perDept("azarmelk"),
        },
        maxPages,
      });
      await audit(
        "OWNER_DISCOVERY_RUN",
        guard.personnelCode,
        JSON.stringify(stages.map((s) => ({ dept: s.department, ran: s.ran, updated: s.recordsUpdated, newlyFilled: s.recordsNewlyFilled }))),
      );
      return Response.json({ ok: true, stages });
    }

    const dept = getJahatDepartment(department);
    if (!dept) {
      return errorResponse(
        new MelkApiError("UNKNOWN", "دپارتمان نامعتبر است — مقدارهای مجاز: kalanshahr | royalmelk | azarmelk | all", 400, false),
      );
    }
    const stage = await discoverJahatDepartmentOwners(db, dept.key, { credentials: perDept(dept.key), maxPages });
    await audit(
      "OWNER_DISCOVERY_RUN",
      guard.personnelCode,
      JSON.stringify({ dept: stage.department, ran: stage.ran, updated: stage.recordsUpdated, newlyFilled: stage.recordsNewlyFilled }),
    );
    // بی‌اعتبارنامه = صادقانه ran:false — خطای HTTP نیست (قانون ۱۶)
    return Response.json({ ok: true, stages: [stage] });
  } catch (err) {
    if (err instanceof MelkApiError) return errorResponse(err);
    return errorResponse(new MelkApiError("UNKNOWN", "خطا در کشف زندهٔ موبایل مالک دپارتمان‌ها.", 500, false));
  }
}
