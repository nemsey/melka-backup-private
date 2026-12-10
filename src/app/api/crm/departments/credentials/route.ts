/**
 * GET    /api/crm/departments/credentials — فهرست ماسک‌شدهٔ اعتبارنامه‌های خزانه (فرم تنظیمات)
 * POST   /api/crm/departments/credentials — ذخیرهٔ امن (AES-256-GCM) در DepartmentCredential
 * DELETE /api/crm/departments/credentials — حذف اعتبارنامهٔ یک دپارتمان
 * ---------------------------------------------------------------------------
 * PN-084 (DIR-OWNER-EXTRACTION-SUPREME · «دستور ۱» — Credential Injection):
 * «فرم تنظیمات پیشرفته: در صفحهٔ تنظیمات → دپارتمان‌ها، یک فرم کامل برای ورود اطلاعات
 * (موبایل + رمز عبور برای کلانشهر/رویال‌ملک، و توکن برای آذرملک) بسازید؛
 * ذخیره‌سازی امن: جدول DepartmentCredential با رمزنگاری AES-256؛
 * متغیرهای محیطی (Fallback): پشتیبانی خواندن از env».
 *
 * فقط OWNER — راز هرگز به بیرون برنمی‌گردد (فقط نمای ماسک‌شده)؛ audit کامل.
 */

import { NextRequest } from "next/server";
import { MelkApiError } from "@/lib/melk-api/types";
import { errorResponse, requireRole } from "@/lib/auth/guard";
import { audit } from "@/lib/auth/session";
import {
  listDepartmentCredentialViews,
  saveDepartmentCredential,
  deleteDepartmentCredential,
  type DepartmentCredentialInput,
} from "@/lib/integrations/jahat/department-vault";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";

/** P2-03 — روت‌ها هرگز import مستقیم @/lib/db ندارند (الگوی db تنبل) */
async function getDb(): Promise<import("@prisma/client").PrismaClient> {
  const mod = (await import("@/lib/db")) as { db: import("@prisma/client").PrismaClient };
  return mod.db;
}

export async function GET(request: NextRequest) {
  const role = await requireRole(request, "OWNER", "GET /api/crm/departments/credentials");
  if (role instanceof MelkApiError) return errorResponse(role);
  try {
    const db = await getDb();
    const credentials = await listDepartmentCredentialViews(db);
    return Response.json({ ok: true, credentials });
  } catch {
    return errorResponse(new MelkApiError("UNKNOWN", "خطا در خواندن خزانهٔ اعتبارنامهٔ دپارتمان‌ها.", 500, false));
  }
}

export async function POST(request: NextRequest) {
  const role = await requireRole(request, "OWNER", "POST /api/crm/departments/credentials");
  if (role instanceof MelkApiError) return errorResponse(role);
  const guard = role.ctx;
  try {
    const db = await getDb();
    const body = (await request.json().catch(() => ({}))) as {
      department?: string;
      username?: string;
      password?: string;
      code?: string;
      token?: string;
    };
    const dept = getJahatDepartment(String(body.department ?? ""));
    if (!dept) {
      return errorResponse(
        new MelkApiError("UNKNOWN", "دپارتمان نامعتبر است — مقدارهای مجاز: kalanshahr | royalmelk | azarmelk", 400, false),
      );
    }
    // راز فقط از بدنهٔ درخواست می‌آید — هرگز از env خوانده نمی‌شود (فرم = ورودی مالک)
    const input: DepartmentCredentialInput = {
      username: typeof body.username === "string" ? body.username : undefined,
      password: typeof body.password === "string" ? body.password : undefined,
      code: typeof body.code === "string" ? body.code : undefined,
      token: typeof body.token === "string" ? body.token : undefined,
    };
    const view = await saveDepartmentCredential(db, dept.key, input);
    await audit(
      "DEPT_CREDENTIAL_SAVE",
      guard.personnelCode,
      JSON.stringify({ department: dept.key, secretKind: view?.secretKind ?? "-", masked: view?.secretMask ?? null }),
    );
    return Response.json({ ok: true, credential: view });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "خطا در ذخیرهٔ امن اعتبارنامه.";
    return errorResponse(new MelkApiError("UNKNOWN", msg, 400, false));
  }
}

export async function DELETE(request: NextRequest) {
  const role = await requireRole(request, "OWNER", "DELETE /api/crm/departments/credentials");
  if (role instanceof MelkApiError) return errorResponse(role);
  const guard = role.ctx;
  try {
    const db = await getDb();
    const body = (await request.json().catch(() => ({}))) as { department?: string };
    const dept = getJahatDepartment(String(body.department ?? ""));
    if (!dept) {
      return errorResponse(new MelkApiError("UNKNOWN", "دپارتمان نامعتبر است.", 400, false));
    }
    const removed = await deleteDepartmentCredential(db, dept.key);
    await audit("DEPT_CREDENTIAL_DELETE", guard.personnelCode, JSON.stringify({ department: dept.key, removed }));
    return Response.json({ ok: true, removed });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "خطا در حذف اعتبارنامه.";
    return errorResponse(new MelkApiError("UNKNOWN", msg, 400, false));
  }
}
