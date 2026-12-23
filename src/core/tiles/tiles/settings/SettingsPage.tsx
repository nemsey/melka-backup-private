"use client";

/**
 * کاشی «تنظیمات عمومی» (P6546/گام صفر — ترتیب و یکپارچگی جدید)
 * ------------------------------------------------------
 * نکته الزامی: نام مالک در ابتدای این بخش نمایش داده می‌شود.
 *
 * ترتیب الزامی بخش‌ها (دستور مالک — گام صفر-۷ · بروزرسانی DIR-FF-TILE-003):
 *   ۰. توکن سامانه‌ها (DIR-TOKEN-EXTRACT-001 — نخستین بخش؛ اتصال حساب شخصی به پنج سامانه)
 *   ۱. اتصال به ملک تبریز (پیکرهٔ یکپارچهٔ همهٔ سامانه‌های ملک تبریز: مدیریت + ARM + PM + GAP + سامانه عمومی)
 *   ۱-ب. اتصال به ملکتون (PN-046/گام صفر — پیکرهٔ یکپارچهٔ همانند تبریز، جایگاه: درست زیر تبریز؛ حساب شخصی = یوزر + پسورد)
 *   ۲. اتصال به دیوار
 *   ۳. اتصال به اینستاگرام
 *   ۴. مغز ملکا (ادغام کاشی M6 با بخش تنظیمات — DIR-FF-TILE-003/ثانیاً: Tier + Brier +
 *      ۲۵ خودتشخیصی + تختهٔ سیاه + فرا-ذهن + موتورها + حلقهٔ سرنوشت + فازهای ۷-۱۱)
 *   ۵. کارهای پس‌زمینه (پایدار در برابر ری‌استارت)
 *
 * DIR-TILES-DELETE-001 (دستور مالک — «تغییرات در کاشی‌ها»/گام اول): بخش
 * «۵ — هشدار فرصت (تطبیق هوشمند)» حذف شد (تنظیمات مرتبط با کاشی تطبیق).
 * DIR-SETTINGS-INSIGHTS-001 (اولاً · دستور مالک ۲۰۲۶-۱۲-۱۳): دو بخش
 * «حساب کاربری و تنظیمات کلی» و «مدیریت دسترسی کارشناسان ملکا» به طور کلی از
 * تنظیمات حذف شدند (حذف نما — روت‌ها/دادهٔ DB محفوظ: قانون دادهٔ مقدس).
 */

import { Card, CardContent } from "@/components/ui/card";
import { BookOpen, PenLine } from "lucide-react";
import type { TilePageProps } from "@/core/tiles/tile-contract";
// P6546/گام صفر — پیکرهٔ یکپارچهٔ «اتصال به ملک تبریز»
import { MelkTabrizConnectionSection } from "./MelkTabrizConnectionSection";
// DIR-TOKEN-EXTRACT-001 — بخش «توکن سامانه‌ها»: نخستین بخش تنظیمات (نکتهٔ ۱ حکم)
import { SystemTokensSection } from "./SystemTokensSection";
// PN-087 (دستور مالک ۱۴۰۵/۰۹/۲۱) — بخش دپارتمان‌های جهات (کلانشهر/رویال‌ملک/آذرملک)
import { DepartmentsSection } from "./DepartmentsSection";
// DIR-DIRECT-SMART-001 (دستور مالک ۲۰۲۶-۱۲-۰۵): فایروال ملک تبریز و مسیر هوشمند مستقیم/رله
import { DirectRouteSection } from "./DirectRouteSection";
// PN-059 (دستور مالک ۱۴۰۵/۰۸/۱۱): بخش «اتصال به ملکتون» حذف شد (حذف کامل ملکتون)
import { DivarConnectionSection } from "./DivarConnectionSection";
// DIR-IG-PURGE-001 (دستور مالک ۲۰۲۶-۱۲-۲۳ · گام اول): بخش «اتصال به اینستاگرام» حذف فراکامل شد
// (فایل InstagramConnectionSection.tsx حذف + نشانگر وضعیت اتصال + روت‌های API + lib/instagram).
import { BrainStatusSection } from "./BrainStatusSection";
// DIR-TILES-DELETE-001 — فقط کارهای پس‌زمینه (هشدار فرصت تطبیق حذف شد — دستور مالک)
import { OpportunityJobsSection } from "./OpportunityJobsSection";
// DIR-SETTINGS-INSIGHTS-001 (اولاً): AccountGeneralSection و PersonnelAccessSection حذف شدند —
// کامپوننت‌های پیشینِ «حساب کاربری و تنظیمات کلی» و «مدیریت دسترسی کارشناسان ملکا»
// از این صفحه رندر نمی‌شوند و فایل‌هایشان حذف گردید (UI حذف · روت‌ها/داده محفوظ).
// DIR-APK-MELKA-001 (گام دوم مالک · ۲ دی ۱۴۰۵): بخش «اپلیکیشن اندروید ملکا» —
// کارت دانلود APK بومی + QR + ردیف اپ رله، از مخزن تحویل پایدار (/deliver).
import { AndroidAppSection } from "./AndroidAppSection";
// PN-031-B (شورا-ن۰۳۹): بنر تازگی سرور — «سرور روی HEAD است» / هشدار جبران خودکار
import { BuildFreshnessBanner } from "./BuildFreshnessBanner";

export function SettingsPage({ onBack }: TilePageProps) {
  void onBack; // بازگشت از پوستهٔ کاشی مدیریت می‌شود
  return (
    <div className="space-y-6">
      {/* ⬇︎ الزامی: نام مالک در ابتدای بخش تنظیمات عمومی */}
      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="p-4 flex items-center gap-3">
          <PenLine className="w-5 h-5 text-primary shrink-0" aria-hidden />
          <p className="text-sm font-bold">
            مالک و برنامه نویس و طراح: سید نعمت اله سیدی
          </p>
        </CardContent>
      </Card>

      {/* PN-031-B (شورا-ن۰۳۹): بنر تازگی سرور — بالای همهٔ بخش‌ها (فقط مالک) */}
      <BuildFreshnessBanner />

      {/* ۰ — DIR-TOKEN-EXTRACT-001: توکن سامانه‌ها — نخستین بخش تنظیمات (نکتهٔ ۱ حکم) */}
      <SystemTokensSection />

      {/* ۱ — اتصال به ملک تبریز (پیکرهٔ یکپارچه — گام صفر-۳) */}
      <MelkTabrizConnectionSection />

      {/* ۱-الف — DIR-DIRECT-SMART-001 (دستور مالک ۲۰۲۶-۱۲-۰۵): فایروال ملک تبریز و مسیر هوشمند مستقیم/رله — درست زیر پیکرهٔ اتصال ملک تبریز */}
      <DirectRouteSection />

      {/* ۱-ب — PN-087: دپارتمان‌های املاک (کلانشهر/رویال‌ملک/آذرملک) — درست زیر پیکرهٔ ملک تبریز */}
      <DepartmentsSection />

      {/* ۲ — اتصال به دیوار */}
      <DivarConnectionSection />

      {/* ۳ — مغز هوشمند و یادگیر ملکا (DIR-IG-PURGE-001: بخش پیشین «۳ — اتصال به اینستاگرام» حذف فراکامل) */}
      <BrainStatusSection />

      {/* ۴ — کارهای پس‌زمینه (پایدار در برابر ری‌استارت) — DIR-TILES-DELETE-001: کارت هشدار فرصت حذف شد */}
      <OpportunityJobsSection />

      {/* ۵ — DIR-APK-MELKA-001 (گام دوم مالک): اپلیکیشن اندروید ملکا — APK قابل
          دانلود + QR + اپ رلهٔ پس‌زمینه، از مخزن تحویل (قانون فایل v3) */}
      <AndroidAppSection />

      {/* DIR-SETTINGS-INSIGHTS-001 (اولاً · دستور مالک ۲۰۲۶-۱۲-۱۳): بخش‌های
          «حساب کاربری و تنظیمات کلی» و «مدیریت دسترسی کارشناسان ملکا» به طور کلی
          حذف شدند — روت‌های API و دادهٔ DB محفوظ ماندند (قانون دادهٔ مقدس). */}

      {/* ۸ — PN-043-F1 (شورا-ن۰۸۷): «مدیریت کاربران ملک تبریز» حذف شد (UI حذف · دادهٔ مقدس در DB محفوظ) */}

      {/* اعتبار */}
      <Card>
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-primary" aria-hidden />
            <span className="text-sm font-bold">ملکا — اکوسیستم هوشمند ملک ایران</span>
          </div>
          <span className="text-xs text-muted-foreground">نسخه ۱٫۰٫۰</span>
        </CardContent>
      </Card>
    </div>
  );
}


/** P6549 — خروجی پیش‌فرض برای بارگذاری تنبل (lazyPage) */
export default SettingsPage;
