/**
 * ListingRepository — قرارداد دسترسی به کاشی آگهی
 * ------------------------------------------------------
 * دامنه: ListingRecord (فرم ۵ گامی).
 * مصرف‌کننده‌ها: ایجنت آگهی، روت‌های listings/**، روت divar/ads/[token]/register.
 *
 * DIR-IG-PURGE-001 (دستور مالک ۲۰۲۶-۱۲-۲۳): دامنهٔ InstagramPostLog و
 * InstagramConnection + متدهای وابسته (listRecentPostLogs · getInstagramConnection ·
 * updateInstagramPublication) حذف فراکامل شدند — بسته به حذف اتصال اینستاگرام.
 */
import type { ListingDTO } from "./dto";

/** داده به‌روزرسانی نتیجه انتقال CRM روی فایل (مسیر ثبت از فایل‌یابی) */
export interface ListingCrmTransferUpdate {
  armPropertyId: string | null;
  crmTransferredAt: Date;
  crmTransferJson: string;
  /** پاک‌سازی صریح مشتری آرم — عین update قدیم روت register (اختیاری) */
  armCustomerId?: string | null;
}

export interface ListingRepository {
  /** فایل‌های اخیر — مرتب بر اساس createdAt نزولی (ایجنت آگهی) */
  listRecent(take: number): Promise<ListingDTO[]>;
  /** یک فایل با شناسه (روت‌های جزئیات/ویرایش/انتقال) */
  findById(id: string): Promise<ListingDTO | null>;
  /** ثبت نتیجه انتقال CRM (درون‌ریزی خودکار از فایل‌یابی) */
  updateCrmTransfer(id: string, data: ListingCrmTransferUpdate): Promise<void>;
}
