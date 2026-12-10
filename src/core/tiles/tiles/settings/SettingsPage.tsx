"use client";

/**
 * کاشی «تنظیمات عمومی» (P6546/گام صفر — ترتیب و یکپارچگی جدید)
 * ------------------------------------------------------
 * نکته الزامی: نام مالک در ابتدای این بخش نمایش داده می‌شود.
 *
 * ترتیب الزامی بخش‌ها (دستور مالک — گام صفر-۷ · بروزرسانی DIR-FF-TILE-003):
 *   ۱. اتصال به ملک تبریز (پیکرهٔ یکپارچهٔ همهٔ سامانه‌های ملک تبریز: مدیریت + ARM + PM + GAP + سامانه عمومی)
 *   ۱-ب. اتصال به ملکتون (PN-046/گام صفر — پیکرهٔ یکپارچهٔ همانند تبریز، جایگاه: درست زیر تبریز؛ حساب شخصی = یوزر + پسورد)
 *   ۲. اتصال به دیوار
 *   ۳. اتصال به اینستاگرام
 *   ۴. مغز ملکا (ادغام کاشی M6 با بخش تنظیمات — DIR-FF-TILE-003/ثانیاً: Tier + Brier +
 *      ۲۵ خودتشخیصی + تختهٔ سیاه + فرا-ذهن + موتورها + حلقهٔ سرنوشت + فازهای ۷-۱۱)
 *   ۵. کارهای پس‌زمینه (پایدار در برابر ری‌استارت)
 *   ۶. حساب کاربری و تنظیمات کلی (ادغام حساب کاربری + تم نمایش + زبان + راهنما)
 *   ۷. مدیریت دسترسی کارشناسان
 *
 * DIR-TILES-DELETE-001 (دستور مالک — «تغییرات در کاشی‌ها»/گام اول): بخش
 * «۵ — هشدار فرصت (تطبیق هوشمند)» حذف شد (تنظیمات مرتبط با کاشی تطبیق)؛
 * ترتیب تازه: مغز ← کارهای پس‌زمینه ← حساب کاربری ← مدیریت دسترسی.
 */

import { Card, CardContent } from "@/components/ui/card";
import { BookOpen, PenLine } from "lucide-react";
import type { TilePageProps } from "@/core/tiles/tile-contract";
// P6546/گام صفر — پیکرهٔ یکپارچهٔ «اتصال به ملک تبریز»
import { MelkTabrizConnectionSection } from "./MelkTabrizConnectionSection";
// PN-087 (دستور مالک ۱۴۰۵/۰۹/۲۱) — بخش دپارتمان‌های جهات (کلانشهر/رویال‌ملک/آذرملک)
import { DepartmentsSection } from "./DepartmentsSection";
// DIR-DIRECT-SMART-001 (دستور مالک ۲۰۲۶-۱۲-۰۵): فایروال ملک تبریز و مسیر هوشمند مستقیم/رله
import { DirectRouteSection } from "./DirectRouteSection";
// PN-059 (دستور مالک ۱۴۰۵/۰۸/۱۱): بخش «اتصال به ملکتون» حذف شد (حذف کامل ملکتون)
import { DivarConnectionSection } from "./DivarConnectionSection";
import { InstagramConnectionSection } from "./InstagramConnectionSection";
import { BrainStatusSection } from "./BrainStatusSection";
// DIR-TILES-DELETE-001 — فقط کارهای پس‌زمینه (هشدار فرصت تطبیق حذف شد — دستور مالک)
import { OpportunityJobsSection } from "./OpportunityJobsSection";
// P6546/گام صفر-۶ — حساب کاربری و تنظیمات کلی (ادغام چهار بخش)
import { AccountGeneralSection } from "./AccountGeneralSection";
// PN-043-F1 (شورا-ن۰۸۷): UI «مدیریت کاربران ملک تبریز» از تنظیمات حذف شد — دادهٔ مقدس در DB محفوظ
// (کامپوننت MelkTabrizUsersSection نگه‌داری شده — گارد audit-stealth-users فایل را می‌خواند)
// PN-017 (شورا-ن۰۲۱ ب): «مدیریت دسترسی کارشناسان ملکا» — جایگاه ۹ (لایهٔ قدیمی PN-008 BLOCK 7)
import { PersonnelAccessSection } from "./PersonnelAccessSection";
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

      {/* ۱ — اتصال به ملک تبریز (پیکرهٔ یکپارچه — گام صفر-۳) */}
      <MelkTabrizConnectionSection />

      {/* ۱-الف — DIR-DIRECT-SMART-001 (دستور مالک ۲۰۲۶-۱۲-۰۵): فایروال ملک تبریز و مسیر هوشمند مستقیم/رله — درست زیر پیکرهٔ اتصال ملک تبریز */}
      <DirectRouteSection />

      {/* ۱-ب — PN-087: دپارتمان‌های املاک (کلانشهر/رویال‌ملک/آذرملک) — درست زیر پیکرهٔ ملک تبریز */}
      <DepartmentsSection />

      {/* ۲ — اتصال به دیوار */}
      <DivarConnectionSection />

      {/* ۳ — اتصال به اینستاگرام */}
      <InstagramConnectionSection />

      {/* ۴ — مغز هوشمند و یادگیر ملکا */}
      <BrainStatusSection />

      {/* ۵ — کارهای پس‌زمینه (پایدار در برابر ری‌استارت) — DIR-TILES-DELETE-001: کارت هشدار فرصت حذف شد */}
      <OpportunityJobsSection />

      {/* ۷ — حساب کاربری و تنظیمات کلی (ادغام: حساب + تم + زبان + راهنما — گام صفر-۶) */}
      <AccountGeneralSection />

      {/* ۸ — PN-043-F1 (شورا-ن۰۸۷): «مدیریت کاربران ملک تبریز» حذف شد (UI حذف · دادهٔ مقدس در DB محفوظ) */}

      {/* ۹ — PN-017 (دستور مالک ۱۴۰۵/۰۷/۱۹): «مدیریت دسترسی کارشناسان ملکا» (جایگاه پیشین مدیریت کاربران — جابه‌جایی کامل) */}
      <PersonnelAccessSection />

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
