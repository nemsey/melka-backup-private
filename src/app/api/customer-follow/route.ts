/**
 * /api/customer-follow — موتور پیگیری مشتریان (DIR-CUSTOMERS-TILE-001 · کاشی «مشتریان» + ستون «ثبت» M2)
 * ------------------------------------------------------------------------------------------------
 * GET  — خلاصهٔ یک‌نگاه: پرونده‌ها + KPI زنده (امروز/معوق/مشروط/فعال) + سطل‌های امروز
 *        (معوق/امروز/پیش‌رو-۷روز) + مجموعهٔ موبایل‌های ثبت‌شده (برای ستون ثبت M2).
 *        پیش از پاسخ، بازپخش خوددرمان ژورنال بقا اجرا می‌شود (مقاومت در برابر ریست).
 * POST — سه عملیاتِ فقط-افزوده (نکتهٔ بسیار مهم ۲ — حذف رکورد محال):
 *        op=register   → ثبت مشتری از ردیف فهرست درخواست M2 (اولین پروسهٔ اقدام — یک‌ضربه، بدون تایپ)
 *        op=action     → ثبت اقدام/نتیجه (دیالوگ بدون-تایپ کاشی مشتریان) + پیگیری خودکار از قواعد موتور
 *        op=reschedule → جابه‌جایی پیگیری (امروز/فردا/۳روز/۷روز) — خودش یک اقدام است (تاریخچه حفظ می‌شود)
 *
 * دوام هر نوشتن: ژورنال-اول (fsync روی دیسک DB + قلعهٔ بقا) → تراکنش DB.
 * دامنه: مالک همهٔ پرونده‌ها؛ مشاور پرونده‌هایی که خودش ساخته است.
 * صفر DELETE — حذف رکورد از هیچ مسیری ممکن نیست (نکتهٔ بسیار مهم ۲).
 */

import { NextRequest } from "next/server";
import { errorResponse, requireSessionAsync } from "@/lib/auth/guard";
import { MelkApiError } from "@/lib/melk-api/types";
import { ensureReplayedOnce } from "@/lib/customer-follow/replay";
import {
  buildSummary,
  logFollowAction,
  registerCustomerFromRequest,
  type FollowActionInput,
} from "@/lib/customer-follow/store";
import type { CustomerActionResult, FollowActionKind, FollowUpType } from "@/lib/customer-follow/types";

const KINDS: FollowActionKind[] = ["register", "offer", "visit", "call", "sms", "negotiation", "reschedule", "reopen"];
const RESULTS: CustomerActionResult[] = [
  "liked",
  "disliked",
  "conditional",
  "new_offer",
  "no_feedback",
  "withdrawn",
  "converted",
];

export async function GET(request: NextRequest) {
  const guard = await requireSessionAsync(request);
  if (guard instanceof MelkApiError) return errorResponse(guard);
  try {
    // بازپخش خوددرمان — پیش از نخستین خواندن، هر خط ژورنالِ غایب در DB برمی‌گردد (مقاومت در برابر ریست)
    await ensureReplayedOnce();
    const summary = await buildSummary({ isOwner: guard.role === "OWNER", personnelCode: guard.personnelCode });
    return Response.json(summary);
  } catch (err) {
    const e = err instanceof MelkApiError ? err : new MelkApiError("UNKNOWN", (err as Error)?.message ?? "خطای سروری", 500, false);
    return errorResponse(e);
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireSessionAsync(request);
  if (guard instanceof MelkApiError) return errorResponse(guard);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return errorResponse(new MelkApiError("UNKNOWN", "بدنهٔ درخواست نامعتبر است.", 400, false));
  }

  try {
    const op = String(body.op ?? "");
    if (op === "register") {
      // ── ثبت مشتری از فهرست درخواست M2 — اولین پروسهٔ اقدام (ستون «ثبت») ──
      const requestId = typeof body.requestId === "string" ? body.requestId : "";
      if (!requestId) {
        return errorResponse(new MelkApiError("UNKNOWN", "شناسهٔ درخواست الزامی است.", 400, false));
      }
      const res = await registerCustomerFromRequest(requestId, guard.personnelCode);
      return Response.json({
        ...res,
        durable: { journal: true, db: true },
        message: res.created
          ? "مشتری در کاشی «مشتریان» ایجاد شد — پیگیری اولیه: تماس آشنایی، فردا."
          : "این مشتری قبلاً ثبت شده بود — درخواست به پرونده‌اش پیوند شد.",
      });
    }

    if (op === "action" || op === "reschedule") {
      const caseMobile = typeof body.caseMobile === "string" ? body.caseMobile : "";
      if (!caseMobile) {
        return errorResponse(new MelkApiError("UNKNOWN", "موبایل پرونده الزامی است.", 400, false));
      }
      if (op === "reschedule") {
        // ── جابه‌جایی پیگیری — خودش یک اقدام است (خط زمانی کامل می‌ماند) ──
        const days = typeof body.days === "number" ? body.days : 1;
        const res = await logFollowAction(
          {
            caseMobile,
            kind: "reschedule",
            followUpDays: days,
            followUpType: (body.followUpType as FollowUpType | undefined) ?? "call",
          },
          guard.personnelCode,
        );
        return Response.json({
          ...res,
          durable: { journal: true, db: true },
          message: days === 0 ? "پیگیری به امروز منتقل شد." : `پیگیری به ${days} روز بعد منتقل شد.`,
        });
      }
      // ── ثبت اقدام/نتیجه — دیالوگ بدون-تایپ (چیپ‌ها، نه تایپ) ──
      const kind = String(body.kind ?? "") as FollowActionKind;
      if (!KINDS.includes(kind) || kind === "register" || kind === "reschedule") {
        return errorResponse(new MelkApiError("UNKNOWN", "نوع اقدام نامعتبر است.", 400, false));
      }
      const result = body.result == null ? null : (String(body.result) as CustomerActionResult);
      if (result && !RESULTS.includes(result)) {
        return errorResponse(new MelkApiError("UNKNOWN", "نتیجهٔ اقدام نامعتبر است.", 400, false));
      }
      if ((kind === "offer" || kind === "visit") && !result) {
        return errorResponse(
          new MelkApiError("UNKNOWN", "برای پیشنهاد/بازدید انتخاب نتیجه الزامی است (پسندید/نپسندید/…).", 400, false),
        );
      }
      const input: FollowActionInput = {
        caseMobile,
        kind,
        result,
        propertyCode: typeof body.propertyCode === "string" ? body.propertyCode : null,
        note: typeof body.note === "string" && body.note.trim() ? body.note : null,
        followUpAt: typeof body.followUpAt === "string" && body.followUpAt ? body.followUpAt : null,
        followUpDays: typeof body.followUpDays === "number" ? body.followUpDays : null,
        followUpType: typeof body.followUpType === "string" ? (body.followUpType as FollowUpType) : null,
      };
      const res = await logFollowAction(input, guard.personnelCode);
      return Response.json({
        ...res,
        durable: { journal: true, db: true },
        message: res.followUpAt
          ? `اقدام ثبت شد — پیگیری بعدی: ${res.nextLabel ?? "تماس"}.`
          : "اقدام ثبت شد — پرونده بسته شد (بدون پیگیری).",
      });
    }

    return errorResponse(new MelkApiError("UNKNOWN", "عملیات نامعتبر است (register|action|reschedule).", 400, false));
  } catch (err) {
    const e = err instanceof MelkApiError ? err : new MelkApiError("UNKNOWN", (err as Error)?.message ?? "خطای سروری", 500, false);
    return errorResponse(e);
  }
}
