/**
 * ورود مرورگری آذرملک — نقطهٔ سازگاری روی موتور عمومی (DIR-MASTER-TOUCH)
 * ---------------------------------------------------------------------------
 * دوران DIR-SYNERGY-MASTER (فاز اول/۳) این فایل موتور اختصاصی آذرملک بود؛
 * به حکم DIR-MASTER-TOUCH («Playwright Everywhere») موتور به `headless-jahat.ts`
 * ارتقا یافت تا «هر سه دپارتمان» (کلانشهر · رویال‌ملک · آذرملک) با همان
 * مرورگر ایزوله سشن بگیرند و داده (مالک/متقاضی) را از Network Interception
 * شکار کنند. این فایل اکنون فقط پوشش سازگاری است:
 *   · azarmelkHeadlessLogin → jahatHeadlessLogin(آذرملک) — عین رفتار قبل
 *   · azarmelkHeadlessLoginWith → jahatHeadlessLoginWith(آذرملک, chromium mock)
 * صداقت (قانون ۱۶): غیبت باینری = headless_unavailable؛ ورود ردشده = auth_failed.
 */

import type { HeadlessCapture, HeadlessLoginResult } from "./headless-jahat";
import { jahatHeadlessLogin, jahatHeadlessLoginWith } from "./headless-jahat";
import { getJahatDepartment } from "./departments";

export type { HeadlessCapture, HeadlessLoginResult };

/**
 * ورود مرورگری ایزولهٔ آذرملک — موبایل/رمز از خزانه؛ خروجی توکن + کوکی + شکار.
 * ⚠ فقط از owner-discovery.ts فراخوانده می‌شود (زیر قفل discovery:dept:azarmelk).
 */
export async function azarmelkHeadlessLogin(phone: string, password: string): Promise<HeadlessLoginResult> {
  const dept = getJahatDepartment("azarmelk");
  if (!dept) return { ok: false, state: "auth_failed", detail: "رجیستری آذرملک یافت نشد" };
  return jahatHeadlessLogin(dept, phone, password);
}

/** بدنهٔ ورود مرورگری — سازگاری تست‌ها (Chromium سرکش mock) روی موتور عمومی */
export async function azarmelkHeadlessLoginWith(
  chromium: { launch: (opts?: { headless?: boolean }) => Promise<import("playwright").Browser> },
  phone: string,
  password: string,
): Promise<HeadlessLoginResult> {
  const dept = getJahatDepartment("azarmelk");
  if (!dept) return { ok: false, state: "auth_failed", detail: "رجیستری آذرملک یافت نشد" };
  return jahatHeadlessLoginWith(dept, chromium, phone, password);
}
