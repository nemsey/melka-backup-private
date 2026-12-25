"use client";

/**
 * بخش «اپلیکیشن اندروید ملکا» — DIR-APK-MELKA-001 (گام دوم مالک · ۲ دی ۱۴۰۵)
 * ---------------------------------------------------------------------------
 * «فایل apk قابل دانلود اپلیکیشن اندروید ملکا ساخته شود و در تنظیمات ملکا
 *  قرار گیرد» — کارت دانلود APK بومی ملکا:
 *
 * · APK بومی WebView (جاوا خالص، صفر وابستگی): com.melka.app · نسخهٔ ۱.۰.۰ ·
 *   minSdk 26 (اندروید ۸+) · امضای v2+v3 با keystore مالک (melka-relay.jks).
 * · مسیر عمومی پایدار: /deliver/apk/melka-app.apk (درخت public — از بیلد
 *   مستقل است؛ گارد test موجودیتش را تضمین می‌کند).
 * · نشانی سرور در اپ قابل تغییر است (صفحهٔ خطا ← «تغییر نشانی سرور») — اگر
 *   لینک پیش‌نمایش عوض شد، نیازی به APK تازه نیست.
 * · اپ رلهٔ ملکا (PN-031-D) هم در ردیف دوم برگشت داده شد: /deliver/pn031d/.
 * · QR برای دانلود مستقیم روی گوشی (بدون جابجایی فایل): deliver/apk/qr-melka-app.png
 */

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Smartphone, Download, ShieldCheck, Radio } from "lucide-react";
import { useEffect, useState } from "react";

/** شناسنامهٔ بیلد APK — هم‌گام با scripts/dir-apk-melka-001/build-apk.sh */
const APK_INFO = {
  href: "/deliver/apk/melka-app.apk",
  version: "۱٫۰٫۰",
  minAndroid: "اندروید ۸ به بالا",
  sizeMb: "۰٫۰۵ مگابایت",
  shaShort: "50630426",
  buildLabel: "۲ دی ۱۴۰۵",
} as const;

const RELAY_INFO = {
  href: "/deliver/pn031d/melka-relay.apk",
  version: "۱٫۰٫۰",
  sizeMb: "۵٫۶ مگابایت",
  shaShort: "20e5967f",
} as const;

export function AndroidAppSection() {
  const [apkExists, setApkExists] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    // شاهد زندهٔ موجودیت فایل عمومی (HEAD — سبک، بدون دانلود)
    fetch(APK_INFO.href, { method: "HEAD" })
      .then((r) => {
        if (alive) setApkExists(r.ok);
      })
      .catch(() => {
        if (alive) setApkExists(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <Card data-testid="android-app-section">
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-lg flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-primary" aria-hidden />
            اپلیکیشن اندروید ملکا
          </CardTitle>
          <Badge variant="outline" className="gap-1">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden /> امضاشده با کلید مالک
          </Badge>
        </div>
        <CardDescription>
          نسخهٔ اندرویدی بومی ملکا — نصب مستقیم با فایل APK؛ همان داشبورد زنده را روی گوشی
          باز می‌کند و نشانی سرور از صفحهٔ خطای خودش قابل تغییر است.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="rounded-lg border bg-muted/30 p-2.5 space-y-1">
            <p className="text-muted-foreground">نسخه</p>
            <p className="font-bold">{APK_INFO.version}</p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-2.5 space-y-1">
            <p className="text-muted-foreground">حجم</p>
            <p className="font-bold">{APK_INFO.sizeMb}</p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-2.5 space-y-1">
            <p className="text-muted-foreground">سازگاری</p>
            <p className="font-bold">{APK_INFO.minAndroid}</p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-2.5 space-y-1">
            <p className="text-muted-foreground">SHA-256</p>
            <p className="font-bold font-mono text-[10px] truncate" dir="ltr" title="اثر انگشت فایل">
              {APK_INFO.shaShort}…
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button asChild className="gap-2 font-bold">
            <a href={APK_INFO.href} download="melka-app.apk">
              <Download className="w-4 h-4" aria-hidden />
              دانلود APK ملکا
            </a>
          </Button>
          <span className="text-[11px] text-muted-foreground">ساخت: {APK_INFO.buildLabel}</span>
          {apkExists !== null && (
            <Badge variant={apkExists ? "secondary" : "destructive"} className="text-[10px]">
              {apkExists ? "فایل در مسیر عمومی موجود است" : "فایل یافت نشد — بیلد را اجرا کنید"}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* QR درون‌خطی — اسکن با گوشی دیگر، دانلود مستقیم روی همان دستگاه */}
          <img
            src="/deliver/apk/qr-melka-app.png"
            alt="QR دانلود APK ملکا"
            width={112}
            height={112}
            className="rounded-lg border bg-background"
            loading="lazy"
          />
          <p className="text-[11px] text-muted-foreground leading-relaxed max-w-xs">
            با دوربین گوشی، QR را اسکن کنید تا لینک دانلود APK باز شود؛ یا همین دکمهٔ بالا روی
            مرورگر گوشی، فایل را مستقیم دانلود می‌کند. مسیر ثابت: <span dir="ltr">/deliver/apk/melka-app.apk</span>
          </p>
        </div>

        <p className="text-[11px] text-muted-foreground leading-relaxed">
          راهنمای نصب: پس از دانلود، در تنظیمات اندروید اجازهٔ «نصب از منابع ناشناس» را برای
          مرورگر/ملکا فعال کنید و فایل را باز کنید. اگر لینک سامانه در آینده تغییر کند، در خود
          اپ (صفحهٔ خطا ← «تغییر نشانی سرور») نشانی تازه را وارد کنید — نیاز به APK جدید نیست.
        </p>

        {/* اپ رلهٔ ملکا (PN-031-D) — ردیف دوم: همان تحویل پیشین، بازگردانده به مسیر عمومی */}
        <div className="rounded-xl border border-dashed p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-primary" aria-hidden />
            <div>
              <p className="text-xs font-bold">اپ رلهٔ ملکا (نسخهٔ پس‌زمینه)</p>
              <p className="text-[10px] text-muted-foreground">
                {RELAY_INFO.version} · {RELAY_INFO.sizeMb} · SHA-256 {RELAY_INFO.shaShort}…
              </p>
            </div>
          </div>
          <a
            href={RELAY_INFO.href}
            download="melka-relay.apk"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
          >
            <Download className="w-3.5 h-3.5" aria-hidden />
            دانلود APK رله
          </a>
        </div>
      </CardContent>
    </Card>
  );
}
