"use client";

/**
 * MelkaApp — ریشهٔ جزیرهٔ کلاینت (PN-013 فاز ۴: Server Shell + Client Islands)
 * ---------------------------------------------------------------------------
 * ماشین وضعیت: boot → auth → otp → home ⇄ tile
 * این ماژول تنها روتر سبک است: store + بووت نشست + اسپلش ایستا.
 * سه جزیرهٔ پویا (بدون SSR — محتوایشان به نشست مرورگر وابسته است):
 *   · islands/AuthFlow        → فقط کاربرِ در حال ورود
 *   · islands/DashboardShell  → فقط پس از ورود (framer-motion + رجیستری کاشی)
 *   · islands/UpdateController→ ثبت SW، غیرمسدودکننده
 * اصل: «هر جزیره فقط وقتی بارگذاری می‌شود که به آن نیاز است.»
 */

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { useAppStore } from "@/lib/client/store";
import { OpenInNewTabButton } from "@/components/app/OpenInNewTabButton";
import { useToast } from "@/hooks/use-toast";

const AuthFlow = dynamic(() => import("./islands/AuthFlow"), { ssr: false });
const DashboardShell = dynamic(() => import("./islands/DashboardShell"), { ssr: false });
const UpdateController = dynamic(() => import("./islands/UpdateController"), { ssr: false });

/** جایگزینِ سبک هنگام بارگذاری جزیرهٔ ورود — همان چیدمان اسپلش (CLS صفر) */
function IslandFallback() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background" role="status" aria-label="ملکا در حال آماده‌سازی">
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-600 via-teal-500 to-cyan-500 flex items-center justify-center shadow-xl shadow-primary/25">
        <Loader2 className="w-8 h-8 animate-spin text-white" aria-hidden />
      </div>
      <p className="text-xs text-muted-foreground/80">در حال آماده‌سازی…</p>
    </div>
  );
}

/**
 * DIR-CRASH-SHIELD-001 (دستور مالک ۱۴۰۵/۰۹/۱۵ · رابعاً) — واکسین سراسری:
 * استثناهای هندل‌نشدهٔ window (error/unhandledrejection) دیگر خاموش و مرگبار
 * نیستند — هر یک فقط یک toast ظریف (تعداد محدود در پنجرهٔ زمانی) می‌سازند و
 * در console ثبت می‌شوند؛ رابط کاربر زنده می‌ماند و ریشه‌ها برای اشکال‌زدایی
 * قابل ردیابی‌اند. promise-rejectionها (شبکه/مهلت) شایع‌ترین منبع‌اند.
 */
function useGlobalErrorVaccination() {
  const { toast } = useToast();
  useEffect(() => {
    if (typeof window === "undefined") return;
    let lastToastAt = 0;
    let shown = 0;
    let windowStart = Date.now();
    const RATE_WINDOW_MS = 30_000;
    const RATE_MAX = 3;
    const toastThrottled = (label: string) => {
      const now = Date.now();
      if (now - windowStart > RATE_WINDOW_MS) {
        windowStart = now;
        shown = 0;
      }
      shown += 1;
      if (shown > RATE_MAX) return; // ضد-اسپم: بیش از ۳ توست در ۳۰ ثانیه نیست
      if (now - lastToastAt < 1_000) return;
      lastToastAt = now;
      toast({
        title: "خطای غیرمنتظرهٔ گذرا",
        description: label,
      });
    };
    const onErr = (e: ErrorEvent) => {
      // استثنای رندرِ React خودش به قاب‌های خطا (TileErrorBoundary/error.tsx) می‌رود؛
      // اینجا فقط استثناهای بی‌قابِ runtime (مثل null در callbackهای بومی).
      console.warn("[Melka] استثنای هندل‌نشده:", e.error ?? e.message);
      toastThrottled("یک خطای داخلی رخ داد و مهار شد — سامانه فعال می‌ماند.");
    };
    const onRej = (e: PromiseRejectionEvent) => {
      console.warn("[Melka] rejection هندل‌نشده:", e.reason);
      toastThrottled("یک عملیات پس‌زمینه ناتمام ماند — تلاش دوباره در دسترس است.");
    };
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    return () => {
      window.removeEventListener("error", onErr);
      window.removeEventListener("unhandledrejection", onRej);
    };
  }, [toast]);
}

export function MelkaApp() {
  const stage = useAppStore((s) => s.stage);
  const boot = useAppStore((s) => s.boot);
  const activeTileId = useAppStore((s) => s.activeTileId);

  // واکسین سراسری — DIR-CRASH-SHIELD-001
  useGlobalErrorVaccination();

  // SessionController — بازیابی نشست رمزنگاری‌شده پس از هیدراته‌شدن
  // + پیش‌بارگذاری موازی جزیرهٔ ورود: چانک AuthFlow همزمان با بررسی IndexedDB
  //   دانلود می‌شود (نه پس از آن) — زمان تا فرم تعاملی ورود بهینه می‌ماند.
  useEffect(() => {
    void import("./islands/AuthFlow");
    void boot();
  }, [boot]);

  // پیش‌واکشی داشبورد در بیکاریِ صفحهٔ ورود — الگوی استاندارد جزیره‌ای:
  // کاربر در حال تایپ کد مدیر است؛ چانک سنگین داشبورد (framer-motion + رجیستری
  // کاشی) در همان لحظه در پس‌زمینه می‌آید تا پس از ورود، داشبورد بی‌درنگ باز شود.
  // (تنها هزینه: یک دانلود بی‌استفاده برای بازدیدکننده‌ای که ورود را رها کند.)
  // DIR-MASTER-TOUCH (ثالثاً): مرحلهٔ «otp» حذف شد — تنها کلید ورود، کد مدیر مالک است.
  useEffect(() => {
    if (stage === "auth") {
      void import("./islands/DashboardShell");
    }
  }, [stage]);

  // مرحله راه‌اندازی: بازیابی نشست — اسپلش ایستا (سرور هم همین را می‌فرستد)
  if (stage === "boot") {
    return (
      <div data-melka-boot="1" className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background relative">
        <UpdateController />
        <div className="absolute top-3 start-3 z-50">
          <OpenInNewTabButton />
        </div>
        {/* P6549/۰۳۵-B-ح: هویت برند در نخستین رنگ — LCP همان FCP می‌شود (بدون پرش محتوا) */}
        <div className="flex flex-col items-center gap-3" role="status" aria-label="ملکا در حال راه‌اندازی">
          <div className="melka-boot-logo w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-600 via-teal-500 to-cyan-500 flex items-center justify-center shadow-xl shadow-primary/25">
            <Loader2 className="w-8 h-8 animate-spin text-white" aria-hidden />
          </div>
          <h1 className="text-2xl font-extrabold text-primary">ملکا</h1>
          <p className="text-sm text-muted-foreground">اکوسیستم هوشمند ملک ایران</p>
          <p className="text-xs text-muted-foreground/80">در حال بازیابی نشست امن…</p>
        </div>
      </div>
    );
  }

  // مرحلهٔ ورود — جزیرهٔ AuthFlow (بدون رجیستری کاشی و framer-motion)
  if (stage === "auth") {
    return (
      <div className="min-h-screen bg-background">
        <UpdateController />
        <div className="fixed top-3 start-3 z-50">
          <OpenInNewTabButton />
        </div>
        <AuthFlow />
      </div>
    );
  }

  // داشبورد — جزیرهٔ کامل (اسپلش نشست + سربرگ + کاشی‌ها + ناوبری پایین)
  return (
    <div className="min-h-screen bg-background">
      <UpdateController />
      <div className="fixed top-3 start-3 z-50">
        <OpenInNewTabButton />
      </div>
      <DashboardShell stage={stage} activeTileId={activeTileId} />
    </div>
  );
}
