/**
 * کمکی‌های مشترک مسیرهای API کاشی آگهی
 */

import { toListingRow, priceEvaluationLabel, seriousnessLabel, desirabilityLabel, sellReasonLabel, type ListingRecordDTO } from "./types";

/** ردیف UI امن — هرگز throw نمی‌کند (DIR-IG-PURGE-001: پارامتر ساختاری — DTO بدون فیلدهای اینستاگرام هم پذیرفته می‌شود) */
export function toListingRowSafe(rec: ListingRecordDTO): ReturnType<typeof toListingRow> {
  return toListingRow(rec);
}

/** برچسب‌های فارسی گام ۵ برای پیش‌نمایش انتقال */
export function stepFiveLabels(rec: ListingRecordDTO): {
  priceEvaluation: string;
  desirabilityLevel: string;
  userSeriousness: string;
  sellReason: string;
} {
  return {
    priceEvaluation: priceEvaluationLabel(rec.priceEvaluation),
    desirabilityLevel: desirabilityLabel(rec.desirabilityLevel),
    userSeriousness: seriousnessLabel(rec.userSeriousness),
    sellReason: sellReasonLabel(rec.sellReason),
  };
}

export { listingReadiness } from "./store";
