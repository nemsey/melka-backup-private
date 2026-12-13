"use client";

/**
 * AuthFlow — جزیرهٔ جریان ورود (PN-013 فاز ۴: Server Shell + Client Islands)
 * ---------------------------------------------------------------------------
 * DIR-MASTER-TOUCH (ثالثاً · ۱۴۰۵/۱۰/۰۱): تنها کلید ورود به ملکا، کد مدیر مالک
 * است — AuthScreen فقط فرم مالک را نشان می‌دهد؛ صفحهٔ OTP حذف شد (مسیر
 * کارشناس/مهمان به حکم مالک بسته شد). با بارگذاری پویا فقط برای کاربرِ
 * وارد‌نشده؛ کاربر دارای نشست معتبر هرگز این چانک را نمی‌گیرد.
 */

import { AuthScreen } from "@/components/app/AuthScreen";

export default function AuthFlow() {
  return <AuthScreen />;
}
