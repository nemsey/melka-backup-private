/**
 * /api/settings/system-tokens — بخش «حساب مالک» در تنظیمات (DIR-TOKEN-EXTRACT-001)
 * ---------------------------------------------------------------------------
 * نخستین بخش تنظیمات (نکتهٔ ۱ حکم): اتصال حساب شخصی مالک به شش سامانه —
 *   · ARM ملک تبریز  ← «کدپرسنلی + کدپیامکی» (روت موجود /api/arm/connection)
 *   · PM ملک تبریز   ← «کدپرسنلی + کدپیامکی» (روت موجود /api/pm/connection)
 *   · کلانشهر (KSH)  ← «موبایل + کدپیامکی» (این روت)
 *   · رویال‌ملک (RLM) ← «موبایل + کدپیامکی» (این روت)
 *   · آذرملک (AZM)   ← «موبایل + کدپیامکی» (این روت)
 *   · ملکتون (MKT)   ← «نام کاربری + رمز عبور» (این روت — DIR-MKT-EXPAND-002 گام سوم)
 *   · آشیانه (ASH)   ← «موبایل + رمز عبور» (این روت — DIR-ASH-SENSITIVE-EXTRACT-001)
 *
 * GET  — وضعیت اتصال هر هفت سامانه (خزانهٔ سشن مادر + وضعیت آخرین کشف)
 * POST — عملیات: request-otp | verify | discover | reset  (KSH/RLM/AZM)
 *        connect-mkt | reset-mkt | sync-mkt                (MKT — یوزر+پسورد)
 *        connect-ash | reset-ash | sync-ash                (ASH — موبایل+رمز · شاهکار M1 مالک/آدرس + M2 متقاضی)
 *
 * DIR-MKT-EXPAND-002 · گام سوم (نکتهٔ ۳ حکم): کارت ملکتون در همین بخش؛ راز فقط
 * در خزانهٔ AES-256-GCM (DepartmentSession 'melketun' = vault:department:MKT:credentials)
 * ذخیره می‌شود — هرگز در env/کد/لاگ. عین همان الگو برای ASH ('ashyaneh').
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

/** GET — وضعیت اتصال شش سامانه (بدون هیچ تماس شبکه — فقط خواندن DB) */
export async function GET(request: NextRequest) {
  const guard = await requireSessionAsync(request);
  if (guard instanceof MelkApiError) return errorResponse(guard);

  const [jahat, tabrizMother, pmRow, mkt, ash, ...discoveries] = await Promise.all([
    readDeptTokenStatuses().catch(() => [] as DeptTokenStatusView[]),
    readTabrizMotherStatus(),
    getIntegrationRepository().getPmConnection().catch(() => null),
    // DIR-MKT-EXPAND-002 · گام سوم — وضعیت ملکتون (خزانه + آخرین سینک)
    import("@/lib/integrations/melketun/mkt-connector").then((m) => m.readMktStatus(null)).catch(() => null),
    // DIR-ASH-SENSITIVE-EXTRACT-001 — وضعیت آشیانه (خزانه + آخرین استخراج حساس)
    import("@/lib/integrations/ashyaneh/ashyaneh-connector").then((m) => m.readAshStatus(null)).catch(() => null),
    readDeptDiscoveryState("tabriz"),
    readDeptDiscoveryState("kalanshahr"),
    readDeptDiscoveryState("royalmelk"),
    readDeptDiscoveryState("azarmelk"),
  ]);

  return Response.json({
    ok: true,
    /** کلانشهر/رویال‌ملک/آذرملک — خزانهٔ سشن مادر + آخرین کشف (کشف‌ها: [tabriz, ksh, rlm, azm]) */
    jahat: jahat.map((j, i) => ({ ...j, discovery: discoveries[i + 1] })),
    /** ملکتون (MKT) — حساب شخصی یوزر+پسورد (DIR-MKT-EXPAND-002 · گام سوم · نکتهٔ ۳) */
    melketun: mkt,
    /** آشیانه (ASH) — حساب شخصی موبایل+رمز (DIR-ASH-SENSITIVE-EXTRACT-001 · شاهکار M1 مالک/آدرس + M2 متقاضی) */
    ashyaneh: ash,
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

  let body: { action?: "request-otp" | "verify" | "discover" | "reset" | "connect-mkt" | "reset-mkt" | "sync-mkt" | "connect-ash" | "reset-ash" | "sync-ash" | "request-otp-ash" | "verify-ash-otp"; system?: string; phone?: string; code?: string; username?: string; password?: string; ownerMobile?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return errorResponse(new MelkApiError("UNKNOWN", "بدنه درخواست نامعتبر است.", 400, false));
  }

  // ── DIR-MKT-EXPAND-002 · گام سوم — سامانهٔ ملکتون (MKT): یوزر + پسورد ──
  // راز فقط در خزانهٔ AES-256-GCM (DepartmentSession 'melketun') — هرگز در env/کد/لاگ.
  if (body.action === "connect-mkt" || body.action === "reset-mkt" || body.action === "sync-mkt") {
    const mkt = await import("@/lib/integrations/melketun/mkt-connector");
    if (body.action === "connect-mkt") {
      if (!body.username?.trim() || !body.password) {
        return errorResponse(new MelkApiError("UNKNOWN", "نام کاربری و رمز عبور MKT هر دو الزامی است.", 400, false));
      }
      const result = await mkt.connectMkt(null, {
        username: body.username.trim(),
        password: body.password,
        ownerMobile: body.ownerMobile ?? undefined,
      });
      // راز هرگز در حسابرسی نمی‌نشیند — فقط وضعیت (قانون PII خام)
      await audit("MKT_TOKEN_CONNECT", guard.personnelCode, `dept=melketun; ok=${result.ok}; code=${result.code ?? ""}`);
      if (!result.ok) {
        return Response.json({ ok: false, code: result.code ?? "UNKNOWN", message: result.message }, { status: 422 });
      }
      // اتصال/ثبت برقرار شد → سینک همان‌جا در پس‌زمینه (fire-and-forget — قانون ۱۸)
      if (result.code !== "NETWORK") {
        void mkt.runMktSync(null, { source: "manual" }).catch(() => undefined);
      }
      return Response.json({ ok: true, message: result.message, code: result.code ?? undefined });
    }
    if (body.action === "reset-mkt") {
      const ok = await mkt.clearMktCredentials(null);
      await audit("MKT_TOKEN_RESET", guard.personnelCode, `dept=melketun; ok=${ok}`);
      return Response.json({ ok, message: ok ? "اتصال MKT پاک شد — ثبت مجدد با نام کاربری و رمز عبور." : "پاک‌سازی خزانه ناموفق بود." });
    }
    // sync-mkt — اجرای دستی سینک (شفافیت — بدون اتصال مجدد)
    const stats = await mkt.runMktSync(null, { source: "manual" });
    await audit("MKT_TOKEN_SYNC", guard.personnelCode, `dept=melketun; state=${stats.state}`);
    return Response.json({ ok: true, stats });
  }

  // ── DIR-ASH-SENSITIVE-EXTRACT-001 (شاهکار ASH) — سامانهٔ آشیانه (ASH) ──
  // گام سوم مالک (اصلاح): توکن ASH با «موبایل مالک + کدپیامکی» (کد یکبار مصرف سایت).
  // راز/سشن فقط در خزانهٔ AES-256-GCM (DepartmentSession 'ashyaneh') — هرگز در env/کد/لاگ.
  if (body.action === "request-otp-ash") {
    if (!body.phone?.trim()) {
      return errorResponse(new MelkApiError("UNKNOWN", "شماره موبایل مالک الزامی است.", 400, false));
    }
    const ash = await import("@/lib/integrations/ashyaneh/ashyaneh-connector");
    const result = await ash.requestAshOtp(body.phone.trim());
    await audit("ASH_TOKEN_OTP_REQUEST", guard.personnelCode, `dept=ashyaneh; ok=${result.ok}; code=${result.code ?? ""}`);
    if (!result.ok) {
      return Response.json({ ok: false, code: result.code ?? "UNKNOWN", message: result.message }, { status: 422 });
    }
    return Response.json({ ok: true, message: result.message });
  }
  if (body.action === "verify-ash-otp") {
    if (!body.phone?.trim() || !body.code) {
      return errorResponse(new MelkApiError("UNKNOWN", "شماره موبایل مالک و کد پیامکی هر دو الزامی است.", 400, false));
    }
    const ash = await import("@/lib/integrations/ashyaneh/ashyaneh-connector");
    const result = await ash.verifyAshOtp(null, body.phone.trim(), body.code);
    await audit("ASH_TOKEN_OTP_VERIFY", guard.personnelCode, `dept=ashyaneh; ok=${result.ok}; code=${result.code ?? ""}`);
    if (!result.ok) {
      return Response.json({ ok: false, code: result.code ?? "UNKNOWN", message: result.message }, { status: 422 });
    }
    // توکن برقرار شد → استخراج حساس M1 مالک/آدرس + M2 متقاضی همان‌جا در پس‌زمینه (قانون ۱۸)
    void ash.runAshSensitiveExtraction(null, { source: "manual" }).catch(() => undefined);
    return Response.json({ ok: true, message: result.message });
  }
  if (body.action === "connect-ash" || body.action === "reset-ash" || body.action === "sync-ash") {
    const ash = await import("@/lib/integrations/ashyaneh/ashyaneh-connector");
    if (body.action === "connect-ash") {
      if (!body.phone?.trim() || !body.password) {
        return errorResponse(new MelkApiError("UNKNOWN", "شماره تماس و رمز عبور حساب آشیانه هر دو الزامی است.", 400, false));
      }
      const result = await ash.connectAsh(null, {
        phone: body.phone.trim(),
        password: body.password,
        ownerMobile: body.ownerMobile ?? undefined,
      });
      // راز هرگز در حسابرسی نمی‌نشیند — فقط وضعیت (قانون PII خام)
      await audit("ASH_TOKEN_CONNECT", guard.personnelCode, `dept=ashyaneh; ok=${result.ok}; code=${result.code ?? ""}`);
      if (!result.ok) {
        return Response.json({ ok: false, code: result.code ?? "UNKNOWN", message: result.message }, { status: 422 });
      }
      // اتصال برقرار شد → استخراج حساس M1 مالک/آدرس + M2 متقاضی همان‌جا در پس‌زمینه (قانون ۱۸)
      if (result.code !== "NETWORK") {
        void ash.runAshSensitiveExtraction(null, { source: "manual" }).catch(() => undefined);
      }
      return Response.json({ ok: true, message: result.message, code: result.code ?? undefined });
    }
    if (body.action === "reset-ash") {
      const ok = await ash.clearAshCredentials(null);
      await audit("ASH_TOKEN_RESET", guard.personnelCode, `dept=ashyaneh; ok=${ok}`);
      return Response.json({ ok, message: ok ? "اتصال ASH پاک شد — ثبت مجدد با شماره تماس و رمز عبور." : "پاک‌سازی خزانه ناموفق بود." });
    }
    // sync-ash — اجرای دستی استخراج حساس (شفافیت — بدون اتصال مجدد)
    const stats = await ash.runAshSensitiveExtraction(null, { source: "manual" });
    await audit("ASH_TOKEN_SYNC", guard.personnelCode, `dept=ashyaneh; state=${stats.state}`);
    return Response.json({ ok: true, stats });
  }

  if (!isJahatKey(body.system)) {
    return errorResponse(
      new MelkApiError("UNKNOWN", "سامانهٔ پشتیبانی‌شده: kalanshahr | royalmelk | azarmelk | melketun | ashyaneh (ARM/PM از روت خودشان).", 400, false),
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
    // DIR-GOLDEN-DISCOVERIES-2026-12-26 — مراحل طلایی شبکهٔ تطبیق CRM هم در پس‌زمینه
    void (async () => {
      try {
        const { runJahatOwnerDiscovery } = await import("@/lib/integrations/jahat/owner-discovery");
        await runJahatOwnerDiscovery(null, deptKey, { source: "manual" });
        const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
        const dept = getJahatDepartment(deptKey);
        if (dept?.dialect === "v2-public") {
          const { runGoldenEstateOwnerExtraction, runGoldenRequestPoolExtraction } = await import("@/lib/integrations/jahat/golden-extractor");
          await runGoldenEstateOwnerExtraction(null, deptKey, { source: "manual" });
          await runGoldenRequestPoolExtraction(null, deptKey, { source: "manual" });
        }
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
    // DIR-GOLDEN-DISCOVERIES-2026-12-26 — مراحل طلایی (شبکهٔ تطبیق CRM) همراه کشف دستی
    let golden: { owner: string; requests: string } | null = null;
    try {
      const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
      const dept = getJahatDepartment(deptKey);
      if (dept?.dialect === "v2-public") {
        const { runGoldenEstateOwnerExtraction, runGoldenRequestPoolExtraction } = await import("@/lib/integrations/jahat/golden-extractor");
        const gOwner = await runGoldenEstateOwnerExtraction(null, deptKey, { source: "manual" });
        const gReq = await runGoldenRequestPoolExtraction(null, deptKey, { source: "manual" });
        golden = {
          owner: `مالک ${gOwner.withOwnerMobile}/${gOwner.targets} آگهی — ${gOwner.detail}`,
          requests: `متقاضی ${gReq.applicantsNamed} نام · ${gReq.applicantsMobile} موبایل از ${gReq.requestsDiscovered} درخواست — ${gReq.detail}`,
        };
      }
    } catch { /* طلایی خاموش — کشف اصلی پاسخ داده (قانون ۱۸) */ }
    await audit("DEPT_TOKEN_DISCOVER", guard.personnelCode, `dept=${deptKey}; state=${stats.state}`);
    return Response.json({ ok: true, stats, golden });
  }

  return errorResponse(new MelkApiError("UNKNOWN", "action نامعتبر: request-otp | verify | discover | reset", 400, false));
}
