"use client";

/**
 * سلول «فایل مناطق» — ستون مناطق فهرست درخواست‌ها (P6526/ب)
 * ---------------------------------------------------------------------------
 * دستور مالک: «در ستون مناطق، فهرست درخواست برخی از رکوردها دارای مناطق
 * زیادی هستند؛ لذا رکوردهای ستون مناطق بصورت یک فایل نمایش داده شود.»
 *
 * رفتار:
 *   • ۰ منطقه            → جای‌نگهدار شفاف «در نوبت تکمیل از سامانه»
 *   • ۱ تا ۳ منطقه        → متن سادهٔ درون‌خطی (فشرده — ردیف کشیده نمی‌شود)
 *   • بیش از ۳ منطقه      → چیپ «فایل مناطق (N منطقه)» که با کلیک، «فایل»
 *                            مناطق را در دیالوگ سندمانند باز می‌کند: سرصفحهٔ
 *                            سند (کد درخواست)، شمار مناطق، و فهرست شماره‌دار
 *                            تمام مناطق با اسکرول داخلی.
 *
 * قانون فهرست (AGENTS.md §6): سلول‌های جدول همیشه text-xs — فونت یکدست؛
 * این سلول نیز از همان قانون پیروی می‌کند (فونت درشت در سلول وجود ندارد).
 */

import { useState } from "react";
import { Button } from "@/components/ui/button";
// P6549/قانون ۰۳۵-B/ج-۹ — فایل مناطق در «صفحه‌گوشهٔ پایین» (الگوی موبایل؛ روی دسکتاپ هم از پایین)
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Badge } from "@/components/ui/badge";
import { FileText, MapPin } from "lucide-react";
import { faDigits, faNumber } from "@/lib/format";

/** آستانهٔ فایل‌شدن — بیش از این تعداد، مناطق به شکل «فایل» نمایش داده می‌شوند */
export const AREAS_FILE_THRESHOLD = 3;

/** منبع دادهٔ سند مناطق — صداقت provenance (قانون ۱۴):
 *  تبریز = سامانهٔ ARM ملک تبریز (PN-059: ملکتون حذف شد) */
const AREAS_SOURCE_FA: Record<string, string> = {
  tabriz: "عین دادهٔ سامانه ARM MTB",
};

export function AreasFileCell({
  requestCode,
  areaNames,
  tenant = "tabriz",
  threshold = AREAS_FILE_THRESHOLD,
  docTitle,
  docDescription,
}: {
  requestCode: string;
  areaNames: string[];
  tenant?: string;
  /** آستانهٔ فایل‌شدن — بیش از این تعداد، مناطق به شکل «فایل» نمایش داده می‌شوند
   *  (کاشی مشتریان: ۲ — گام اول بند ۳ دستور ۲۰۲۶-۱۲-۳۰) */
  threshold?: number;
  /** عنوان سند — پیش‌فرض الگوی M2؛ کاشی‌های دیگر هویت خود را می‌گذارند */
  docTitle?: string;
  /** توضیح سند — پیش‌فرض provenance منبع M2 */
  docDescription?: string;
}) {
  const [open, setOpen] = useState(false);

  // هنوز از سامانه تکمیل نشده — جای‌نگهدار شفاف
  if (!areaNames || areaNames.length === 0) {
    return <span className="text-muted-foreground">در نوبت تکمیل از سامانه</span>;
  }

  // تعداد کم — متن سادهٔ درون‌خطی (قانون فهرست: فشرده و یک‌خطی حداکثر)
  if (areaNames.length <= threshold) {
    return (
      <span className="inline-flex items-start gap-1.5 leading-relaxed">
        <MapPin className="w-3.5 h-3.5 text-sec-m2-700 mt-0.5 shrink-0" aria-hidden />
        {areaNames.join("، ")}
      </span>
    );
  }

  // تعداد زیاد — نمایش فایل‌گونه (دستور ب): چیپ + صفحه‌گوشهٔ پایین سند مناطق
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-7 gap-1.5 px-2.5 text-xs font-bold"
        data-testid="areas-file-button"
        aria-label={`فایل مناطق درخواست کد ${faDigits(requestCode)} — ${faNumber(areaNames.length)} منطقه`}
        onClick={() => setOpen(true)}
      >
        <FileText className="w-3.5 h-3.5 text-sec-m2-700 shrink-0" aria-hidden />
        فایل مناطق
        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 tabular-nums">
          {faNumber(areaNames.length)}
        </Badge>
      </Button>
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title={docTitle ?? `فایل مناطق — درخواست کد ${faDigits(requestCode)}`}
        description={docDescription ?? `${faNumber(areaNames.length)} منطقهٔ منتخب این درخواست — ${AREAS_SOURCE_FA[tenant] ?? AREAS_SOURCE_FA.tabriz}`}
      >
        {/* سند مناطق — فهرست شماره‌دار با اسکرول داخلی (سند بلند، ردیف جدول را نمی‌کشد) */}
        <div
          className="rounded-lg border bg-muted/20 overflow-y-auto"
          data-testid="areas-file-list"
          role="document"
          aria-label={`سند فهرست ${faNumber(areaNames.length)} منطقهٔ منتخب`}
        >
          <ol className="divide-y">
            {areaNames.map((name, i) => (
              <li key={`${name}-${i}`} className="flex items-center gap-2.5 px-3 py-2 text-xs">
                <span
                  className="w-6 h-6 min-w-6 inline-flex items-center justify-center rounded-md bg-primary/10 text-primary font-bold text-[10px] tabular-nums"
                  aria-hidden
                >
                  {faNumber(i + 1)}
                </span>
                <span className="font-medium leading-relaxed">{name}</span>
                <MapPin className="w-3 h-3 text-sec-m2-700 ms-auto shrink-0" aria-hidden />
              </li>
            ))}
          </ol>
        </div>
        <p className="text-xs text-muted-foreground text-center border-t pt-2 mt-2">
          پایان فایل — {faNumber(areaNames.length)} منطقه در این سند ثبت شده است.
        </p>
      </BottomSheet>
    </>
  );
}
