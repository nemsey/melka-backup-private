/**
 * /api/settings/system-tokens — بخش «توکن سامانه‌ها» در تنظیمات (DIR-TOKEN-EXTRACT-001)
 * ---------------------------------------------------------------------------
 * نخستین بخش تنظیمات (نکتهٔ ۱ حکم): اتصال حساب شخصی مالک به پنج سامانه —
 *   · ARM ملک تبریز  ← «کدپرسنلی + کدپیامکی» (روت موجود /api/arm/connection)
 *   · PM ملک تبریز   ← «کدپرسنلی + کدپیامکی» (روت موجود /api/pm/connection)
 *   · کلانشهر (KSH)  ← «موبایل + کدپیامکی» (این روت)
 *   · رویال‌ملک (RLM) ← «موبایل + کدپیامکی» (این روت)
 *   · آذرملک (AZM)   ← «موبایل + کدپیامکی» (این روت)
 *
 * GET  — وضعیت اتصال هر پنج سامانه (خزانهٔ سشن مادر + وضعیت آخرین کشف)
 * POST — عملیات: request-otp | verify | discover  (فقط KSH/RLM/AZM؛ ARM/PM روت خودشان)
 *
 * کشف زندهٔ ۱۴۰۵/۰۹/۲۵: هر سه سامانهٔ جهات ورود OTP هم‌شکل دارند
 * (باندل پنل‌ها شاهد) و پاسخ ورود سه توکن می‌دهد: token/accessToken/refreshToken —
 * هر سه در خزانه ذخیره می‌شوند تا زنجیرهٔ تمدید خودکار (auth.refresh) سشن را
 * تا ~۳۰ روز زنده نگه دارد (نقص جریان قبلی: ذخیره‌نشدن refreshToken).
 */

import { NextRequest } from "next/server";
import { errorResponse, requireRole, requireSessionAsync } from "@/lib/auth/guard";
import { MelkApiError } from "@/lib/melk-api/types";
import { audit } from "@/lib/auth/session";
import { getIntegrationRepository } from "@/core/repositories";
import {
  readDeptTokenStatuses,
  readDeptDiscoveryState,
  readTabrizMotherStatus,
  requestDeptOtp,
  verifyDeptOtp,
  type DeptTokenStatusView,
} from "@/lib/integrations/jahat/dept-token-connect";

const JAHAT_KEYS = ["kalanshahr", "royalmelk", "azarmelk"] as const;
type JahatKey = (typeof JAHAT_KEYS)[number];

function isJahatKey(v: unknown): v is JahatKey {
  return typeof v === "string" && (JAHAT_KEYS as readonly string[]).includes(v);
}

/** GET — وضعیت اتصال پنج سامانه (بدون هیچ تماس شبکه — فقط خواندن DB) */
export async function GET(request: NextRequest) {
  const guard = await requireSessionAsync(request);
  if (guard instanceof MelkApiError) return errorResponse(guard);

  const [jahat, tabrizMother, pmRow, ...discoveries] = await Promise.all([
    readDeptTokenStatuses().catch(() => [] as DeptTokenStatusView[]),
    readTabrizMotherStatus(),
    getIntegrationRepository().getPmConnection().catch(() => null),
    readDeptDiscoveryState("tabriz"),
    readDeptDiscoveryState("kalanshahr"),
    readDeptDiscoveryState("royalmelk"),
    readDeptDiscoveryState("azarmelk"),
  ]);

  return Response.json({
    ok: true,
    /** کلانشهر/رویال‌ملک/آذرملک — خزانهٔ سشن مادر + آخرین کشف (کشف‌ها: [tabriz, ksh, rlm, azm]) */
    jahat: jahat.map((j, i) => ({ ...j, discovery: discoveries[i + 1] })),
    /** ملک تبریز — سلسلهٔ ARM/PM (توکن نشست جاری + سشن مادر + آخرین کشف) */
    tabriz: {
      arm: { connected: Boolean(guard.armTokens?.accessToken), hasRefresh: Boolean(guard.armTokens?.refreshToken) },
      pm: {
        status: (pmRow?.status as "connected" | "disconnected" | "pending" | "error") ?? "disconnected",
        hasToken: Boolean(pmRow?.tokenEnc),
        personnelCode: pmRow?.personnelCode ?? null,
      },
      motherSession: tabrizMother,
      discovery: discoveries[0],
    },
  });
}

/** POST — عملیات اتصال (فقط مالک — HOTFIX-03/SEC-6 عین روت PM) */
export async function POST(request: NextRequest) {
  const role = await requireRole(request, "OWNER", "POST /api/settings/system-tokens");
  if (role instanceof MelkApiError) return errorResponse(role);
  const guard = role.ctx;

  let body: { action?: "request-otp" | "verify" | "discover" | "reset"; system?: string; phone?: string; code?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return errorResponse(new MelkApiError("UNKNOWN", "بدنه درخواست نامعتبر است.", 400, false));
  }
  if (!isJahatKey(body.system)) {
    return errorResponse(
      new MelkApiError("UNKNOWN", "سامانهٔ پشتیبانی‌شده: kalanshahr | royalmelk | azarmelk (ARM/PM از روت خودشان).", 400, false),
    );
  }
  const deptKey = body.system;

  // ── ارسال کد پیامکی ورود دپارتمان ──
  if (body.action === "request-otp") {
    if (!body.phone) {
      return errorResponse(new MelkApiError("UNKNOWN", "شماره موبایل الزامی است.", 400, false));
    }
    const result = await requestDeptOtp(deptKey, body.phone);
    await audit("DEPT_TOKEN_OTP_REQUEST", guard.personnelCode, `dept=${deptKey}; ok=${result.ok}`);
    if (!result.ok) {
      return Response.json({ ok: false, code: result.code ?? "UNKNOWN", message: result.message }, { status: 422 });
    }
    return Response.json({ ok: true, message: result.message });
  }

  // ── تأیید کد + اتصال حساب شخصی (سه توکن در خزانهٔ سشن مادر) ──
  if (body.action === "verify") {
    if (!body.phone || !body.code) {
      return errorResponse(new MelkApiError("UNKNOWN", "شماره موبایل و کد پیامکی الزامی است.", 400, false));
    }
    const result = await verifyDeptOtp(deptKey, body.phone, body.code);
    await audit("DEPT_TOKEN_CONNECT", guard.personnelCode, `dept=${deptKey}; ok=${result.ok}`);
    if (!result.ok) {
      return Response.json({ ok: false, code: result.code ?? "UNKNOWN", message: result.message }, { status: 422 });
    }
    // اتصال برقرار شد → کشف مالک/درخواست همین حالا در پس‌زمینه شروع شود
    // (fire-and-forget — خطایش فقط لاگ؛ پاسخ مسدود نمی‌شود — قانون ۱۸)
    void (async () => {
      try {
        const { runJahatOwnerDiscovery } = await import("@/lib/integrations/jahat/owner-discovery");
        await runJahatOwnerDiscovery(null, deptKey, { source: "manual" });
      } catch (err) {
        const { logEvent } = await import("@/lib/logger");
        logEvent({
          level: "error",
          category: "sync",
          operation: "dept-token-connect-discovery",
          status: "fail",
          errorCode: "DISCOVERY_AFTER_CONNECT_FAILED",
          detail: { department: deptKey, error: err instanceof Error ? err.message : String(err) },
        });
      }
    })();
    return Response.json({ ok: true, message: result.message, horizonIso: result.horizonIso });
  }

  // ── ریست اتصال دپارتمان (کلید ریست مالک — گام اول DIR-USER-SCOPE-EXTRACTION) ──
  // «با تعبیهٔ کلید ریست مالک در صورت تمایل نسبت به ثبت مجدد آن اقدام کند»:
  // منطق در سرویس (خلوص روت — P2-03)؛ حذف فقط با فرمان صریح مالک.
  if (body.action === "reset") {
    const { resetDeptConnection } = await import("@/lib/integrations/jahat/dept-token-connect");
    const result = await resetDeptConnection(deptKey);
    await audit("DEPT_TOKEN_RESET", guard.personnelCode, `dept=${deptKey}; ok=${result.ok}`);
    return Response.json({ ok: result.ok, message: result.message });
  }

  // ── اجرای دستی کشف همین دپارتمان (شفافیت — بدون اتصال مجدد) ──
  if (body.action === "discover") {
    const { runJahatOwnerDiscovery } = await import("@/lib/integrations/jahat/owner-discovery");
    const stats = await runJahatOwnerDiscovery(null, deptKey, { source: "manual" });
    await audit("DEPT_TOKEN_DISCOVER", guard.personnelCode, `dept=${deptKey}; state=${stats.state}`);
    return Response.json({ ok: true, stats });
  }

  return errorResponse(new MelkApiError("UNKNOWN", "action نامعتبر: request-otp | verify | discover | reset", 400, false));
}
