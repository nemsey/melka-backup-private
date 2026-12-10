"use client";

/**
 * BottomNav — ناوبری پایین «دسترسی سریع به کاشی‌ها» (قانون ظاهر فاخر ۰۳۵-B — بخش ج/۳)
 * ------------------------------------------------------------------
 * DIR-FF-TILE-003 (دستور مالک ۱۴۰۵/۰۸/۳۰ · ثالثاً) — هفت آیتم به ترتیب الزامی.
 * DIR-CUST-LOG-001 (اصلاح ثانیاً — گزارش نهایی): کاشی «تغییرات» حذف و کاشی
 * «مدیریت مشتری» افزوده شد؛ کارشناسان نیز به نوار آمد — ترتیب الزامی هشت‌گانه:
 *   فایل‌یابی · آگهی · درخواست · مدیریت مشتری · معاملات · کارشناسان · تطبیق · تنظیمات
 * (کاشی «تغییرات» از نوار حذف شد — عین دستور مالک؛ روی هوم فقط-مالک باقی است)
 * DIR-TILES-DELETE-001 (دستور مالک — «تغییرات در کاشی‌ها/گام اول): آیتم «تطبیق»
 * حذف شد — ترتیب هفت‌گانه: فایل‌یابی · آگهی · درخواست · مدیریت مشتری · معاملات · کارشناسان · تنظیمات
 * · نکتهٔ مالک (پابرجا): آیتم‌ها «با فونت ریز» — زیبا و خوانا و بدون هیچ تداخل:
 *   آیکون size-3.5 + برچسب ۸.۵px + چرخش دوخطی خودکار برای برچسب‌های بلند
 *   (مثل «مدیریت مشتری») — هیچ آیتمی از سلول خود بیرون نمی‌زند.
 * · فقط موبایل (md:hidden) — دسکتاپ از کاشی‌های هوم استفاده می‌کند.
 * · رنگ فعال = رنگ اختصاصی همان بخش (نظام رنگ ۱۳گانه) · Ripple + Haptic.
 * · مرز دسترسی عین هوم (PN-008 BLOCK 7): کاشی‌ها بر اساس tileAccess پنهان
 *   می‌شوند — ستون‌ها با شمارِ آیتم‌های مرئی سازگار می‌مانند.
 * · Safe-area (نوار iOS) · اندازهٔ تاچ ≥ ۴۴px · ARIA (nav + aria-current).
 */

import { Building2, ClipboardList, FileCheck2, HeartHandshake, Radar, Settings2, Users } from "lucide-react";
import { useAppStore } from "@/lib/client/store";
import { haptic } from "@/lib/haptics";
import type { LucideIcon } from "lucide-react";

const ITEMS: { id: string; label: string; icon: LucideIcon; activeClass: string }[] = [
  { id: "file-finder", label: "فایل‌یابی", icon: Radar, activeClass: "text-sec-finder-700 dark:text-sec-finder-300" },
  { id: "arm-listings", label: "آگهی", icon: Building2, activeClass: "text-sec-m1-700 dark:text-sec-m1-300" },
  { id: "arm-requests", label: "درخواست", icon: ClipboardList, activeClass: "text-sec-m2-700 dark:text-sec-m2-300" },
  // DIR-CUST-LOG-001 — کاشی هوشمند مدیریت مشتری (چهارم، پس از درخواست)
  { id: "customer-mgmt", label: "مدیریت مشتری", icon: HeartHandshake, activeClass: "text-sec-mgmt-700 dark:text-sec-mgmt-300" },
  { id: "transactions-contracts", label: "معاملات", icon: FileCheck2, activeClass: "text-sec-m3-700 dark:text-sec-m3-300" },
  { id: "experts", label: "کارشناسان", icon: Users, activeClass: "text-sec-m4-700 dark:text-sec-m4-300" },
  // DIR-TILES-DELETE-001 — آیتم «تطبیق» حذف شد (دستور مالک — حذف فراکامل کاشی تطبیق)
  { id: "settings", label: "تنظیمات", icon: Settings2, activeClass: "text-sec-settings-700 dark:text-sec-settings-300" },
];

export function BottomNav() {
  const activeTileId = useAppStore((s) => s.activeTileId);
  const stage = useAppStore((s) => s.stage);
  const openTile = useAppStore((s) => s.openTile);
  const userRole = useAppStore((s) => s.user?.role ?? "CONSULTANT");
  const tileAccess = useAppStore((s) => s.tileAccess);

  if (stage !== "home" && stage !== "tile") return null;

  // همان فرمول دسترسی هوم (PN-008 BLOCK 7) — مرز دسترسی کاشی‌ها حفظ می‌شود
  const allowed = (id: string) =>
    userRole === "OWNER" || !tileAccess || tileAccess.tiles.includes(id) || id === "settings";
  const visible = ITEMS.filter((it) => allowed(it.id));
  if (visible.length === 0) return null;

  return (
    <nav
      aria-label="ناوبری اصلی اپلیکیشن"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 pb-[env(safe-area-inset-bottom)]"
    >
      <ul
        className="grid h-14 max-w-lg mx-auto"
        style={{ gridTemplateColumns: `repeat(${visible.length}, minmax(0, 1fr))` }}
      >
        {visible.map(({ id, label, icon: Icon, activeClass }) => {
          const active = activeTileId === id;
          return (
            <li key={label} className="flex">
              <button
                type="button"
                aria-current={active ? "page" : undefined}
                aria-label={label}
                onClick={() => {
                  haptic("tap");
                  openTile(id);
                }}
                className={`relative flex-1 min-h-11 min-w-0 flex flex-col items-center justify-center gap-0.5 px-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset rounded-lg active:scale-95 transition-transform motion-reduce:transition-none ${active ? activeClass : "text-muted-foreground"}`}
              >
                <span aria-hidden className={`absolute -top-px h-0.5 w-7 rounded-full ${active ? "bg-current" : "bg-transparent"}`} />
                {/* نکتهٔ مالک (پابرجا): فونت ریز — زیبا و خوانا و بدون تداخل؛
                    برچسب‌های بلند (مدیریت مشتری) دوخطی می‌شوند — بیرون‌زدگی صفر */}
                <Icon className="size-3.5" aria-hidden />
                <span className="text-[8.5px] font-medium leading-[1.15] text-center w-full break-words hyphens-none">{label}</span>
                <span aria-hidden className="ripple-host absolute inset-0 rounded-lg overflow-hidden" />
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
