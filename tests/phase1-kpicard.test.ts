/**
 * تست‌های PHASE 1 — P1-01a: کامپوننت مشترک KpiCard
 * ------------------------------------------------------
 * پوشش:
 *   ۱. قرارداد رندر (به‌روز DIR-SETTINGS-INSIGHTS-001 رابعاً — ارتقای فراژرف زیبایی)
 *   ۲. ادعاهای ساختاری: تعریف یگانه + استفاده صفحات + صفر بلوک قدیمی
 *   ۳. چهره‌های تازه: نوار پیشرفت ٪دار (استخراج خودکار از مقدار) + چیپ کپسولی
 */

import { describe, expect, test } from "bun:test";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { Users, Scale, Phone } from "lucide-react";
import { KpiCard } from "@/components/app/shared";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const TILES = "/home/z/my-project/src/core/tiles/tiles";
const CRM_PAGES = [
  "transactions-contracts/TransactionsTab.tsx",
  "experts/ExpertsPage.tsx",
];

describe("P1-01a / KpiCard — قرارداد رندر (به‌روز DIR-SETTINGS-INSIGHTS-001 رابعاً)", () => {
  test("سبک div (معاملات/کارشناسان): نشان آیکون بزرگ‌تر rounded-2xl + حلقه + هاور نرم کارت", () => {
    const html = renderToString(
      h(KpiCard, {
        label: "کل کاربران",
        value: 123,
        icon: Users,
        iconAs: "div",
        iconWrapperClassName: "bg-primary/10",
        iconColorClassName: "text-primary",
      })
    );
    expect(html).toContain(
      'class="w-11 h-11 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover/kpi:scale-105 ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.08]"'
    );
    expect(html).toContain('class="lucide lucide-users w-5 h-5 text-primary"');
    expect(html).toContain('class="text-xl font-extrabold tabular-nums"');
    expect(html).toContain("group/kpi");
    expect(html).toContain("hover:shadow-md");
    expect(html).not.toContain("animate-pulse"); // مقدار تعریف‌شده → بدون اسکلتون
  });

  test("سبک span (پنج صفحه دیگر): tone کامل روی ظرف + آیکون بی‌رنگ + کارت حاشیه‌دار", () => {
    const html = renderToString(
      h(KpiCard, {
        label: "شاخص تعادل بازار",
        value: "۴۲٪",
        icon: Scale,
        iconWrapperClassName: "bg-primary/10 text-primary",
        cardClassName: "border-border/60",
      })
    );
    expect(html).toContain(
      'class="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 bg-primary/10 text-primary transition-transform duration-300 group-hover/kpi:scale-105 ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.08]"'
    );
    expect(html).toContain('class="lucide lucide-scale w-5 h-5"');
    expect(html).toContain("border-border/60");
  });

  test("DIR-SETTINGS-INSIGHTS-001 (رابعاً) — مقدار ٪دار → نوار پیشرفت شیب‌دار با ARIA و استخراج خودکار درصد", () => {
    const html = renderToString(
      h(KpiCard, {
        label: "اطلاعات مالک",
        value: "۸۸٪",
        icon: Phone,
        iconWrapperClassName: "bg-emerald-50 text-emerald-700",
      })
    );
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="88"');
    expect(html).toContain('aria-valuemin="0"');
    expect(html).toContain('aria-valuemax="100"');
    expect(html).toContain("data-kpi-progress");
    expect(html).toContain("bg-gradient-to-l from-primary via-primary/80 to-primary/40");
    // مقدار غیر درصدی → بدون نوار پیشرفت
    const plain = renderToString(
      h(KpiCard, { label: "کل آگهی ها", value: "۳٬۰۴۴", icon: Users, iconWrapperClassName: "bg-primary/10 text-primary" })
    );
    expect(plain).not.toContain('role="progressbar"');
  });

  test("DIR-SETTINGS-INSIGHTS-001 (رابعاً) — چیپ تفکیکی دپارتمان: کپسول گرد + نقطهٔ رنگی + tooltip کامل", () => {
    const html = renderToString(
      h(KpiCard, {
        label: "کل آگهی ها",
        value: "۳۰۴۴",
        icon: Users,
        iconWrapperClassName: "bg-primary/10 text-primary",
        breakdown: [
          { label: "کلانشهر", value: "۶۱۷", chipClass: "bg-blue-50 text-blue-700 border-blue-200", title: "شمار آگهی‌های کلانشهر" },
        ],
      })
    );
    expect(html).toContain("rounded-full");
    expect(html).toContain('title="شمار آگهی‌های کلانشهر"');
    expect(html).toContain('h-1.5 w-1.5 rounded-full bg-current opacity-70');
  });

  test("مقدار undefined → اسکلتون تپنده (سبک بارگذاری)", () => {
    const html = renderToString(
      h(KpiCard, { label: "کل بازدیدها", value: undefined, icon: Users, iconWrapperClassName: "bg-primary/10 text-primary" })
    );
    expect(html).toContain('class="inline-block h-6 w-14 animate-pulse rounded-md bg-accent align-middle"');
  });

  test("مقدار صفر (۰ عددی) رندر می‌شود — اسکلتون نیست", () => {
    const html = renderToString(
      h(KpiCard, { label: "رد / فسخ‌شده", value: 0, icon: Users, iconWrapperClassName: "bg-rose-100 text-rose-700" })
    );
    expect(html).toContain(">0</p>");
    expect(html).not.toContain("animate-pulse");
  });

  test("valueClassName جایگزین (سبک text-lg + truncate مالی/شاخص/قرارداد/باشگاه)", () => {
    const html = renderToString(
      h(KpiCard, {
        label: "کل قراردادها",
        value: "۵۰۰",
        icon: Users,
        iconWrapperClassName: "bg-primary/10 text-primary",
        valueClassName: "text-lg font-extrabold tabular-nums truncate",
      })
    );
    expect(html).toContain('class="text-lg font-extrabold tabular-nums truncate"');
    expect(html).not.toContain('class="text-xl font-extrabold tabular-nums"');
  });

  test("زیرنویس sub فقط با مقدار تعریف‌شده رندر می‌شود (سبک شاخص قیمت)", () => {
    const withValue = renderToString(
      h(KpiCard, { label: "شاخص کل بازار", value: "۵۰٬۰۰۰٬۰۰۰", icon: Users, iconWrapperClassName: "bg-primary/10 text-primary", sub: "(هر متر)" })
    );
    expect(withValue).toContain('class="text-[11px] leading-4 text-muted-foreground"');
    expect(withValue).toContain("(هر متر)");
    const withoutValue = renderToString(
      h(KpiCard, { label: "شاخص کل بازار", value: undefined, icon: Users, iconWrapperClassName: "bg-primary/10 text-primary", sub: "(هر متر)" })
    );
    expect(withoutValue).not.toContain('class="text-[11px] leading-4 text-muted-foreground"');
  });

  test("labelClassName جایگزین (سبک کارشناسان با truncate)", () => {
    const html = renderToString(
      h(KpiCard, {
        label: "پرتعامل‌ترین مشاور",
        value: "—",
        icon: Users,
        iconAs: "div",
        iconWrapperClassName: "bg-amber-100 dark:bg-amber-950",
        labelClassName: "text-xs text-muted-foreground truncate",
        valueClassName: "text-sm font-extrabold truncate",
      })
    );
    expect(html).toContain('class="text-xs text-muted-foreground truncate"');
    expect(html).toContain('class="text-sm font-extrabold truncate"');
  });
});

describe("P1-01a / KpiCard — ادعاهای ساختاری (grep)", () => {
  test("تعریف KpiCard دقیقاً یک بار در کل کدبیس", () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.name === "node_modules" || e.name.startsWith(".")) continue;
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name)) {
          if (/export function KpiCard/.test(readFileSync(p, "utf8"))) hits.push(p);
        }
      }
    };
    walk("/home/z/my-project/src");
    expect(hits.length).toBe(1);
    expect(hits[0]).toBe("/home/z/my-project/src/components/app/shared/kpi-card.tsx");
  });

  test("هر ۷ صفحه CRM (P6.5-11: بازدیدها حذف؛ سه‌گانه ادغام شد) از KpiCard مشترک import می‌کنند", () => {
    for (const page of CRM_PAGES) {
      const content = readFileSync(join(TILES, page), "utf8");
      expect(content).toContain("KpiCard");
      expect(content).toContain('from "@/components/app/shared"');
    }
  });

  test("صفر بلوک KPI قدیمی (Card + p-4 flex items-center gap-3) در ۷ صفحه CRM", () => {
    for (const page of CRM_PAGES) {
      const content = readFileSync(join(TILES, page), "utf8");
      expect(content).not.toContain('p-4 flex items-center gap-3');
    }
  });
});
