"use client";

/**
 * KpiCard — کارت شاخص آماری مشترک صفحات گزارش CRM (P1-01)
 * ------------------------------------------------------
 * استخراج‌شده از الگوی تکرارشده در ۸ صفحه CRM — ارتقای فراژرف DIR-SETTINGS-INSIGHTS-001
 * (رابعاً · دستور مالک ۲۰۲۶-۱۲-۱۳ — «زیبایی نوشتاری و ظاهری کل بینش‌ها»):
 *   • ظاهری چندوجهی: نشان آیکون بزرگ‌تر (rounded-2xl + حلقهٔ درونی)، هاورِ نرم
 *     (بالاآمدگی ۰٫۵px + سایه + بزرگ‌نمایی آیکون)، نوار پیشرفت شیب‌دار برای
 *     کارت‌های درصدی (استخراج خودکار از مقدار ٪دار)، چیپ‌های تفکیکی
 *     دپارتمان به‌صورت کپسولی با نقطهٔ رنگی.
 *   • قرارداد مقدار دست‌نخورده: value === undefined → اسکلتون تپنده.
 *
 * دو سبک ظرف آیکون (عین مارک‌آپ قبلی صفحات):
 *   • iconAs="div"  — سبک قدیمی معاملات/کارشناسان: پس‌زمینه روی div + رنگ روی خود آیکون
 *   • iconAs="span" — سبک آرایه‌ای (شش صفحه دیگر): tone کامل روی span، آیکون بی‌رنگ
 */

import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

/** DIR-M1-DEPT-001 (اولاً) — یک تراشهٔ تفکیکی آمار در کارت KPI
 *  (برچسب دپارتمان + مقدار؛ رنگ تراشه از رجیستری tenants.ts) */
export interface KpiBreakdownItem {
  label: string;
  value: string;
  /** کلاس رنگ چیپ دپارتمان (مثلاً TENANT_CHIP_CLASS[key]) */
  chipClass?: string;
  title?: string;
}

export interface KpiCardProps {
  /** برچسب شاخص (خط خاکستری ریز) */
  label: string;
  /** مقدار نمایشی — undefined یعنی «در حال بارگذاری» (اسکلتون) */
  value?: string | number;
  icon: LucideIcon;
  /** کلاس‌های ظرف آیکون — سبک div: فقط پس‌زمینه (مثل «bg-primary/10»)؛ سبک span: tone کامل */
  iconWrapperClassName: string;
  /** کلاس رنگ خود آیکون — فقط سبک div (مثل «text-primary») */
  iconColorClassName?: string;
  /** عنصر ظرف آیکون — پیش‌فرض span */
  iconAs?: "div" | "span";
  /** کلاس اضافی Card (مثل «border-border/60») */
  cardClassName?: string;
  /** کلاس جایگزین خط مقدار (مثل «text-lg truncate») — پایه: «text-xl font-extrabold tabular-nums» */
  valueClassName?: string;
  /** کلاس جایگزین برچسب — پایه: «text-xs text-muted-foreground» */
  labelClassName?: string;
  /** زیرنویس ریز زیر مقدار (سبک شاخص قیمت) */
  sub?: string;
  /** DIR-M1-DEPT-001 (اولاً) — آمار به تفکیک دپارتمان زیر مقدار (چیپ‌های ریز) */
  breakdown?: KpiBreakdownItem[];
  /** DIR-SETTINGS-INSIGHTS-001 (رابعاً) — درصد پیشرفت صریح (۰-۱۰۰)؛
   *  غیبت = استخراج خودکار از مقداری که به «٪» ختم می‌شود (هرگز از رشته‌های خام جعل نمی‌شود) */
  progress?: number;
}

/** استخراج درصد از مقدار نمایشی (ارقام فارسی/عربی/لاتین + جداکنندهٔ هزارگان) — قانون ۱۶: فقط عددِ موجود در خود مقدار */
function parseFaPercent(v: string): number | null {
  const m = v.match(/([۰-۹0-9٠-٩٬,.\s]*[۰-۹0-9٠-٩])\s*٪\s*$/);
  if (!m) return null;
  const latin = m[1]
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[٬,]/g, "")
    .trim();
  const n = Number.parseFloat(latin);
  return Number.isFinite(n) ? n : null;
}

export function KpiCard({
  label,
  value,
  icon: Icon,
  iconWrapperClassName,
  iconColorClassName,
  iconAs = "span",
  cardClassName,
  valueClassName,
  labelClassName,
  sub,
  breakdown,
  progress,
}: KpiCardProps) {
  // DIR-SETTINGS-INSIGHTS-001 (رابعاً) — نوار پیشرفت کارت‌های درصدی (٪دار) با تحمیل دامنهٔ ۰ تا ۱۰۰
  const autoProgress = value !== undefined && typeof value === "string" ? parseFaPercent(value) : null;
  const progressPct =
    progress !== undefined
      ? Math.min(100, Math.max(0, Math.round(progress)))
      : autoProgress !== null
        ? Math.min(100, Math.max(0, Math.round(autoProgress)))
        : null;
  const badgeRing = "ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.08]";
  const hoverMotion = "transition-transform duration-300 group-hover/kpi:scale-105";
  const wrapperClass =
    iconAs === "div"
      ? `w-11 h-11 rounded-2xl ${iconWrapperClassName} flex items-center justify-center shrink-0 ${hoverMotion} ${badgeRing}`
      : `w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${iconWrapperClassName} ${hoverMotion} ${badgeRing}`;
  const Wrapper = iconAs;
  return (
    <Card
      className={`group/kpi overflow-hidden transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md ${cardClassName ?? ""}`}
      data-kpi-card={label}
    >
      <CardContent className={`p-4 flex ${breakdown && breakdown.length > 0 ? "items-start" : "items-center"} gap-3`}>
        <Wrapper className={`${wrapperClass}${breakdown && breakdown.length > 0 ? " mt-0.5" : ""}`}>
          <Icon className={`w-5 h-5${iconColorClassName ? ` ${iconColorClassName}` : ""}`} aria-hidden />
        </Wrapper>
        <div className="min-w-0 flex-1">
          <p className={labelClassName ?? "text-xs text-muted-foreground"}>{label}</p>
          <p className={valueClassName ?? "text-xl font-extrabold tabular-nums"}>
            {value === undefined ? (
              <span className="inline-block h-6 w-14 animate-pulse rounded-md bg-accent align-middle" aria-hidden />
            ) : (
              value
            )}
          </p>
          {value !== undefined && progressPct !== null ? (
            <div
              className="mt-1.5 h-1.5 w-full max-w-[9.5rem] overflow-hidden rounded-full bg-muted/70"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPct}
              aria-label={`${label}: ${progressPct} درصد`}
              data-kpi-progress={label}
            >
              <div
                className="h-full rounded-full bg-gradient-to-l from-primary via-primary/80 to-primary/40 transition-[width] duration-700"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          ) : null}
          {value !== undefined && sub ? <p className="text-[11px] leading-4 text-muted-foreground">{sub}</p> : null}
          {value !== undefined && breakdown && breakdown.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1" data-kpi-department-breakdown={label}>
              {breakdown.map((b) => (
                <span
                  key={b.label}
                  title={b.title ?? `${b.label}: ${b.value}`}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-[3px] text-[10px] font-medium leading-4 ${
                    b.chipClass ?? "bg-muted/50 text-muted-foreground border-border"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden />
                  <span className="opacity-90">{b.label}</span>
                  <span className="font-bold tabular-nums">{b.value}</span>
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
