/**
 * ایجنت هوشمند یادگیرندهٔ مولتی‌بینش کاشی «درخواست ملک تبریز» (M2 — P6.5-10 + P6526/الف)
 * ------------------------------------------------------
 * تخصص: پایش و تحلیل کاتالوگ کامل درخواست‌های سامانه ARM ملک تبریز —
 * حجم و جریان درخواست‌ها و تازگی ثبت — با یادگیری از بازخورد مدیر.
 *
 * DIR-M2-INSIGHT-DELETIONS-2026-12-26 (حذفیات فراکامل مالک — تکمیل گام چهارم نشست پیش):
 *   · بینش «کارشناسان پردرخواست MTB (۱۰ نفر برتر)» (ar-top-experts) حذف شد
 *   · بینش «ترکیب وضعیت درخواست‌ها در چرخهٔ فروش» (ar-status) حذف شد
 *   · بینش «پوشش اطلاعات فهرست درخواست MTB» (ar-list-coverage) حذف شد
 * دادهٔ زیرین (ستون‌های فهرست/فیلترها/اکسل) مقدس و دست‌نخورده ماند (قانون دادهٔ مقدس).
 */

import { getRequestRepository, type RequestRepository } from "@/core/repositories";
import { BaseLearningAgent, type InsightCard } from "./base-agent";
import { faNumber } from "@/lib/format";
// DIR-TODAY-DROP-001 — مرزِ «امروز» = نیمه‌شب تقویمی تهران (تک‌منبع حقیقت)
import { tehranDayStartMs } from "@/lib/jalali";

/** وابستگی‌های تزریق‌پذیر ایجنت کاتالوگ درخواست‌های ARM */
export interface ArmRequestAgentDeps {
  request?: RequestRepository;
}

/* DIR-step2-GOLDEN300 — ردیف سبک تحلیلی حذف شد: شمارش‌های تاریخ‌محور اکنون با
   COUNT مستقیم (countCreatedSince) انجام می‌شود؛ واکشی نمونهٔ ردیف‌ها حذف گشت. */

export class ArmRequestAgent extends BaseLearningAgent {
  readonly tileId = "arm-requests";
  readonly name = "ایجنت درخواست MTB";
  // DIR-M2-INSIGHT-DELETIONS-2026-12-26 — TOP_EXPERTS · COMPOSITION · COVERAGE حذف شدند
  readonly insightDomains = ["VOLUME", "FRESHNESS"] as const;

  private readonly repo: RequestRepository;

  constructor(deps?: ArmRequestAgentDeps) {
    super();
    this.repo = deps?.request ?? getRequestRepository();
  }

  protected async computeRawInsights(): Promise<InsightCard[]> {
    const cards: InsightCard[] = [];
    // DIR-step2-GOLDEN300 (بهینه‌سازی فراژرف — سرعت + دقت): شمارش‌های تاریخ‌محور
    // با COUNT مستقیم روی مرز تاریخ — جایگزین واکشی نمونهٔ ۲٬۰۰۰ ردیف کامل و بدون
    // سقفِ نمونه (عدد اکنون شامل همهٔ درخواست‌های دامنه است، نه فقط ۲٬۰۰۰ تای جدیدترین)
    const { total, pending, complete } = await this.repo.countArmEnrichment();
    if (total === 0) return cards;

    // ---- VOLUME: حجم کاتالوگ ----
    const coveragePct = total > 0 ? Math.round((complete / total) * 1000) / 10 : 0;
    cards.push({
      key: "ar-volume",
      domain: "VOLUME",
      title: "حجم کاتالوگ درخواست‌های MTB",
      body: `کاتالوگ درخواست‌های سامانه ARM هم‌اکنون ${faNumber(total)} درخواست را در بر می‌گیرد؛ اطلاعات تماس درخواست‌دهنده (نام کامل و شماره موبایل) برای ${faNumber(complete)} درخواست (${faNumber(coveragePct)}٪) با زنجیرهٔ عین خود سامانه (requests/applicant) تکمیل شده و ${faNumber(pending)} درخواست در نوبت برش‌های بعدی است. نام خانوادگی درخواست‌دهنده از روز نخست برای همهٔ ردیف‌ها از خود فهرست ARM ثبت شده است.`,
      severity: "info",
      metrics: [
        { label: "کل درخواست‌ها", value: faNumber(total) },
        { label: "تکمیل تماس", value: `${faNumber(coveragePct)}٪` },
        { label: "در نوبت غنی‌سازی", value: faNumber(pending) },
      ],
    });

    // DIR-M2-INSIGHT-DELETIONS-2026-12-26 — بینش «کارشناسان پردرخواست MTB (۱۰ نفر برتر)»
    // (ar-top-experts) بنا بر حذفیات فراکامل مالک حذف شد؛ آمار کارشناسان ثبت‌کننده
    // در شاخص KPI فهرست M2 (سرورمحور) زنده است.

    // DIR-M2-INSIGHT-DELETIONS-2026-12-26 — بینش «ترکیب وضعیت درخواست‌ها در چرخهٔ فروش»
    // (ar-status) بنا بر حذفیات فراکامل مالک حذف شد؛ ستون/فیلتر «وضعیت» فهرست و
    // دادهٔ آن در API/اکسل دست‌نخورده ماند (قانون دادهٔ مقدس).

    // DIR-M2-INSIGHT-DELETIONS-2026-12-26 — بینش «پوشش اطلاعات فهرست درخواست MTB»
    // (ar-list-coverage) بنا بر حذفیات فراکامل مالک حذف شد؛ جدول پوشش M2 از
    // /api/coverage مستقل تغذیه می‌شود و زنده ماند.

    // ---- FRESHNESS: تازگی جریان ثبت درخواست‌ها ----
    // DIR-TODAY-DROP-001 — «درخواست امروز» با مرزِ نیمه‌شب تقویمی تهران (پنجرهٔ غلتان
    // ۲۴ساعتهٔ قدیم باعث «کم‌شدنِ امروز» می‌شد؛ درخواست‌ها createdAt واقعی ARM دارند).
    const now = Date.now();
    const dayMs = 86400_000;
    const todayStart = tehranDayStartMs();
    // DIR-step2-GOLDEN300 — «امروز» و «هفته» از COUNT مستقیم با همان مرز تقویمی
    // (دامنهٔ عین قبل: تبریز — tenantId صریح برای حفظ معنای کارت MTB)
    const [today, week] = await Promise.all([
      this.repo.countCreatedSince(new Date(todayStart), "melk-tabriz"),
      this.repo.countCreatedSince(new Date(now - 7 * dayMs), "melk-tabriz"),
    ]);
    cards.push({
      key: "ar-freshness",
      domain: "FRESHNESS",
      title: "تازگی جریان ثبت درخواست",
      body: `امروز ${faNumber(today)} درخواست جدید و در هفت روز گذشته ${faNumber(week)} درخواست در سامانه ARM ثبت شده است. جریان ورودی تقاضا، آینه‌های بازار خرید و اجارهٔ تبریز است؛ با «بروزرسانی از سامانه» جدیدترین‌ها با کد و کارشناس ثبت‌کننده به کاتالوگ اضافه می‌شوند و غنی‌سازی تماس آن‌ها خودکار در اولویت است.`,
      severity: "info",
      metrics: [
        { label: "درخواست امروز (از نیمه‌شب)", value: faNumber(today) },
        { label: "درخواست هفت روز گذشته", value: faNumber(week) },
      ],
    });

    return cards;
  }
}

export const armRequestAgent = new ArmRequestAgent();
