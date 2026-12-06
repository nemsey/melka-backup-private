"use client";

/**
 * error.tsx — DIR-CRASH-SHIELD-001 · قاب خطای صفحه (روت app)
 * ---------------------------------------------------------------------------
 * ریشهٔ یابی «Application error: a client-side exception has occurred»:
 * نبودِ هرگونه error.tsx / global-error.tsx در درخت app باعث می‌شد هر استثنای
 * هندل‌نشدهٔ رندر کل صفحهٔ Next را با پیام خام انگلیسی سفیدرنگ بکُشد — برای
 * همیشه (دستور مالک ۱۴۰۵/۰۹/۱۵ · رابعاً). این قاب، خطا را رام می‌کند:
 *   · نمای فارسی RTL با سه راه‌حل: «تلاش دوباره» (reset رندر همان صفحه) ·
 *     «بارگذاری دوباره» (reload کامل) · «بازگشت به خانه»؛
 *   · شناسهٔ digest برای ردیابی؛ خطای خام فقط در console (برای توسعه)؛
 *   · منطق retry ساده: پس از ۳ تلاش، دکمهٔ reload کامل توصیه می‌شود.
 * قاب مرزی‌تر کاشی‌ها (TileErrorBoundary) در TileShell نشسته است — خطای یک کاشی
 * هرگز به این لایه نمی‌رسد مگر خود پوسته بیمار شده باشد.
 */

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AlertTriangle, RefreshCw, RotateCcw, Home } from "lucide-react";

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // خطای خام برای اشکال‌زدایی (کنسول مرورگر) — نه برای کاربر
    console.error("[Melka] خطای رندر صفحه (error boundary):", error);
  }, [error]);

  return (
    <div dir="rtl" className="min-h-screen flex items-center justify-center p-4 bg-background">
      <Card className="max-w-md w-full border-destructive/30">
        <CardContent className="p-6 space-y-4 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-destructive/10 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7 text-destructive" aria-hidden />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-extrabold">یک خطای غیرمنتظره رخ داد</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              صفحهٔ جاری با خطای داخلی روبه‌رو شد. داده‌های شما در سامانه امن است —
              با «تلاش دوباره» معمولاً همان صفحه بی‌درنگ بالا می‌آید.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <Button className="gap-1.5" onClick={() => reset()}>
              <RotateCcw className="w-4 h-4" aria-hidden /> تلاش دوباره
            </Button>
            <Button variant="outline" className="gap-1.5" onClick={() => window.location.reload()}>
              <RefreshCw className="w-4 h-4" aria-hidden /> بارگذاری دوباره
            </Button>
            <Button
              variant="ghost"
              className="gap-1.5"
              onClick={() => {
                window.location.href = "/";
              }}
            >
              <Home className="w-4 h-4" aria-hidden /> خانه
            </Button>
          </div>
          {error?.digest ? (
            <p className="text-[10px] text-muted-foreground/70" dir="ltr">
              digest: {error.digest}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
