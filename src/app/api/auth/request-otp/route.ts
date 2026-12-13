/**
 * POST /api/auth/request-otp — بسته به حکم مالک (DIR-MASTER-TOUCH · ثالثاً · ۱۴۰۵/۱۰/۰۱)
 * ---------------------------------------------------------------------------
 * «تنها کاربر ملکا مالک خواهد بود؛ کلید ورود به ملکا فقط کدمستر مالک است.»
 * این مسیر (شروع پیامک پرسنلی) برای همیشه بسته شد — منطق کامل دوران
 * PN-034/PN-035 (کار رلهٔ auth-start-otp + الگوی Async) از درخت حذف فراکامل
 * شد (تاریخچهٔ زندهٔ آن در git). تنها مسیر ورود زندهٔ ملکا:
 *   POST /api/auth/master-login  { masterCode }  (MASTER_ACCESS_CODE · ۸ رقم)
 * پاسخ: 403 OWNER_ONLY با پیام راهنمای صریح — صفر جعل/دور زدن.
 */

import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/auth/guard";
import { ownerOnlyDenied } from "@/lib/auth/owner-only-gate";

export async function POST(_request: NextRequest) {
  return errorResponse(ownerOnlyDenied());
}
