/**
 * POST /api/auth/guest-request-otp — بسته به حکم مالک (DIR-MASTER-TOUCH · ثالثاً · ۱۴۰۵/۱۰/۰۱)
 * ---------------------------------------------------------------------------
 * «تنها کاربر ملکا مالک خواهد بود؛ کلید ورود به ملکا فقط کدمستر مالک است.»
 * این مسیر (صدور پیامک مهمان PN-016) برای همیشه بسته شد — منطق کامل
 * (OTP یک‌بارمصرف TTL ۵ دقیقه) از درخت حذف فراکامل شد.
 * تنها مسیر ورود زندهٔ ملکا: POST /api/auth/master-login (MASTER_ACCESS_CODE).
 * پاسخ: 403 OWNER_ONLY با پیام راهنمای صریح.
 */

import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/auth/guard";
import { ownerOnlyDenied } from "@/lib/auth/owner-only-gate";

export async function POST(_request: NextRequest) {
  return errorResponse(ownerOnlyDenied());
}
