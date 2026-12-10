/**
 * ایجنت هوشمند یادگیرندهٔ مولتی‌بینش کاشی «آگهی ملک تبریز» (M1 — P6.5-10 + P6526/الف)
 * ------------------------------------------------------
 * تخصص: پایش و تحلیل رجیستری کامل آگهی‌های چهار دپارتمان (ملک تبریز + کلانشهر +
 * رویال‌ملک + آذرملک) — حجم و ترکیب کاتالوگ به تفکیک دپارتمان و تازگی ثبت —
 * با یادگیری از بازخورد مدیر.
 *
 * DIR-M1-DEPT-001 (دستور مالک — «تغییرات در کاشی‌ها»/گام دوم · ۱۴۰۵/۰۹/۲۲):
 *   · اولاً: بینش‌های «کل آگهی‌ها» (VOLUME) و «آگهی امروز» (FRESHNESS) آمار را
 *     به تفکیک دپارتمان‌ها استخراج می‌کنند (departmentCatalogStats — semantic
 *     صادقانهٔ میدانی از ستون‌های واقعی رکورد؛ قانون ۱۶).
 *   · ثالثاً (حذف فراکامل): بینش‌های «کارشناسان پرآگهی» (TOP_EXPERTS)،
 *     «قطب‌های عرضه آگه در مناطق تبریز» (REGION) و «پوشش اطلاعات فهرست»
 *     (COVERAGE) حذف شدند — عین دستور مالک (جدول‌های متناظر صفحه نیز حذف شدند).
 */

import { getPropertyRecordRepository, getVisitRepository, type PropertyRecordRepository, type VisitRepository } from "@/core/repositories";
import { BaseLearningAgent, type InsightCard } from "./base-agent";
import { mostVisitedProperties } from "./analyzers";
import { faNumber } from "@/lib/format";
// DIR-TODAY-DROP-001 — مرزِ «امروز» = نیمه‌شب تقویمی تهران (تک‌منبع حقیقت)
import { tehranDayStartMs } from "@/lib/jalali";
// DIR-M1-DEPT-001 (اولاً) — برچسب/ترتیب دپارتمان‌ها از رجیستری یگانه
import { TENANT_KEYS, TENANT_FA, TENANT_DB_VALUES } from "@/lib/tenants";

/** وابستگی‌های تزریق‌پذیر ایجنت کاتالوگ آگهی‌های ARM */
export interface ArmListingAgentDeps {
  property?: PropertyRecordRepository;
  visits?: VisitRepository;
}

export class ArmListingAgent extends BaseLearningAgent {
  readonly tileId = "arm-listings";
  readonly name = "ایجنت آگهی ملک تبریز";
  /** P6.5-11 (بند ج) — VISIT_ATTENTION از کاشی حذف‌شدهٔ بازدیدها مهاجرت کرد
   *  DIR-M1-DEPT-001 (ثالثاً): TOP_EXPERTS · REGION · COVERAGE حذف شدند (دستور مالک) */
  readonly insightDomains = ["VOLUME", "FRESHNESS", "VISIT_ATTENTION"] as const;

  private readonly repo: PropertyRecordRepository;
  private readonly visitsRepo: VisitRepository;

  constructor(deps?: ArmListingAgentDeps) {
    super();
    this.repo = deps?.property ?? getPropertyRecordRepository();
    this.visitsRepo = deps?.visits ?? getVisitRepository();
  }

  protected async computeRawInsights(): Promise<InsightCard[]> {
    const cards: InsightCard[] = [];
    // DIR-M1-DEPT-001 (اولاً) — آمار تفکیکی دپارتمان‌ها از COUNT واقعی SQL
    // (هر چهار دپارتمان؛ مستقل از فیلتر؛ «امروز» با مرز نیمه‌شب تقویمی تهران)
    const [deptStats, visits] = await Promise.all([
      this.repo.departmentCatalogStats(new Date(tehranDayStartMs())),
      this.visitsRepo.findAll(),
    ]);
    const totalAll = deptStats.reduce((acc, s) => acc + s.total, 0);
    if (totalAll === 0) return cards;

    // ---- P6.5-11 (بند ج): VISIT_ATTENTION — آگهی‌های پربازدید (مهاجرت از کاشی بازدیدها) ----
    if (visits.length > 0) {
      const hot = mostVisitedProperties(visits, 3);
      if (hot.length > 0 && hot[0].count >= 2) {
        cards.push({
          key: "al-visit-attention",
          domain: "VISIT_ATTENTION",
          title: "آگهی‌های پربازدید مشتریان (از بازدیدهای مهاجرت‌یافته)",
          body: `آگهی کد «${hot[0].code}» با ${faNumber(hot[0].count)} بازدید، پربازدیدترین آگهی است${hot[1] ? `؛ پس از آن آگهی «${hot[1].code}» با ${faNumber(hot[1].count)} بازدید قرار دارد` : ""}. بازدید مکرر روی یک آگهی یعنی تقاضای متمرکز — اگر فروش نهایی نشده، مذاکرهٔ مجدد با مالک پیشنهاد می‌شود.`,
          severity: "positive",
          metrics: hot.map((h) => ({ label: `کد ${h.code}`, value: `${faNumber(h.count)} بازدید` })),
        });
      }
    }

    // ---- DIR-M1-DEPT-001 (اولاً): VOLUME — حجم کاتالوگ چهار دپارتمان به تفکیک ----
    // DIR-OWNER-INSIGHT-SPLIT-001 (گام اول): دو بینش مستقل — «اطلاعات مالک» (نام+موبایل)
    // و «آدرس تکمیل‌شده» — هر یک صادقانه از ستون‌های واقعی رکورد (قانون ۱۶).
    const ownerInfoAll = deptStats.reduce((acc, s) => acc + s.ownerComplete, 0);
    const ownerInfoPct = totalAll > 0 ? Math.round((ownerInfoAll / totalAll) * 1000) / 10 : 0;
    const addressAll = deptStats.reduce((acc, s) => acc + s.addressComplete, 0);
    const addressPct = totalAll > 0 ? Math.round((addressAll / totalAll) * 1000) / 10 : 0;
    const ownerAddrAll = deptStats.reduce((acc, s) => acc + s.ownerAddressComplete, 0);
    const deptLabel = (tenantId: string): string => {
      for (const k of TENANT_KEYS) if (TENANT_DB_VALUES[k] === tenantId) return TENANT_FA[k];
      return tenantId;
    };
    const volumeLines = deptStats
      .map((s) => `«${deptLabel(s.tenantId)}» ${faNumber(s.total)} آگهی`)
      .join(" و ");
    cards.push({
      key: "al-volume",
      domain: "VOLUME",
      title: "حجم رجیستری آگهی‌ها به تفکیک دپارتمان (چهار دپارتمان)",
      body: `کاتالوگ آگهی‌ها هم‌اکنون ${faNumber(totalAll)} آگهی را در بر می‌گیرد: ${volumeLines}. دو بینش مستقل: بینش اطلاعات مالک — نام مالک + موبایل مالک برای ${faNumber(ownerInfoAll)} آگهی (${faNumber(ownerInfoPct)}٪) تکمیل شده است؛ بینش آدرس تکمیل‌شده — آدرس برای ${faNumber(addressAll)} آگهی (${faNumber(addressPct)}٪). این شمارش صادقانه از ستون‌های واقعی رکورد است. برای ملک تبریز، زنجیرهٔ عین خود سامانه (properties/owner + properties/details) غنی‌سازی را پیش می‌برد؛ برای سه دپارتمان، آدرس از همان API عمومی (approximateAddress یا زنجیرهٔ منطقه/محله) استخراج می‌شود و موبایل مالک با «کشف زندهٔ موبایل مالک» (روت owner-discovery با اعتبارنامهٔ حساب مدیر دپارتمان — رجیستری user/owner/getList عین سامانه) استخراج می‌شود — پیش از آن صادقانه تهی است (هرگز موبایل کارشناس جا زده نمی‌شود).`,
      severity: "info",
      metrics: [
        { label: "کل آگهی‌ها", value: faNumber(totalAll) },
        { label: "اطلاعات مالک", value: `${faNumber(ownerInfoPct)}٪` },
        { label: "آدرس تکمیل‌شده", value: `${faNumber(addressPct)}٪` },
        { label: "مالک+آدرس", value: faNumber(ownerAddrAll) },
        ...deptStats.map((s) => ({ label: deptLabel(s.tenantId), value: faNumber(s.total) })),
      ],
    });

    // ---- DIR-M1-DEPT-001 (اولاً): FRESHNESS — تازگی جریان ثبت به تفکیک دپارتمان ----
    // DIR-TODAY-DROP-001 — «آگهی امروز» با مرزِ نیمه‌شب تقویمی تهران محاسبه می‌شود
    // (پنجرهٔ غلتان ۲۴ساعتهٔ رکوردهای بعدازظهر دیروز را ظرف روز حذف می‌کرد و عدد
    // «کم می‌شد» — شاهد مالک: ۶۸←۳۴؛ «هفته» همچنان غلتان ۷روزه است و برچسبش هم همین است).
    const now = Date.now();
    const dayMs = 86400_000;
    const todayStart = tehranDayStartMs();
    const todayAll = deptStats.reduce((acc, s) => acc + s.todayCount, 0);
    // هفتهٔ غلتان ۷روزه از نمونهٔ ۲۰۰۰ ردیف جدیدترین (عین رفتار پیشین)
    const sample = await this.repo.listArmCatalog({}, 2000);
    const week = sample.rows.filter((r) => r.createdAt && now - r.createdAt.getTime() < 7 * dayMs).length;
    cards.push({
      key: "al-freshness",
      domain: "FRESHNESS",
      title: "تازگی جریان ثبت آگهی‌ها به تفکیک دپارتمان",
      body: `امروز ${faNumber(todayAll)} آگهی دارای جریان ثبت/فعالیت و در هفت روز گذشته ${faNumber(week)} آگهی ثبت شده است. با هر بار «بروزرسانی از سامانه»، فهرست تازه و آگهی‌های جدید با کد و کارشناس مسؤول به کاتالوگ اضافه می‌شوند؛ غنی‌سازی تماس مالک جدیدترین‌ها هم خودکار در اولویت است.`,
      severity: "info",
      metrics: [
        { label: "آگهی امروز (از نیمه‌شب)", value: faNumber(todayAll) },
        { label: "آگهی هفت روز گذشته", value: faNumber(week) },
        ...deptStats.map((s) => ({ label: `امروز · ${deptLabel(s.tenantId)}`, value: faNumber(s.todayCount) })),
      ],
    });

    return cards;
  }
}

export const armListingAgent = new ArmListingAgent();
