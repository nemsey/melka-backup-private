/**
 * مپرهای داده جهات → رکوردهای ملکا — PN-087 (گام سوم: پیاده‌سازی داده در کاشی‌های M1-M4)
 * ---------------------------------------------------------------------------
 * اصول (قانون اساسی 2.1):
 *   · لایه ۱ حقیقت: مقادیر عین منبع (rawPrice/rawArea/detailsJson خام)
 *   · داده مقدس: صفر Null-Overwrite — موتور runBulkUpsert با دروازهٔ قانون ۱۹
 *   · پیشوند کد دپارتمانی (KSH-/RML-/AZM-) — محافظت از کلید طبیعی unique سراسری
 *   · مالک واقعی ملک در API عمومی جهات نیست → rawOwnerName/rawOwnerMobile = null
 *     (صداقت داده؛ هرگز موبایل «کارشناس» را به‌جای مالک نمی‌نشانیم)
 *   · کارشناس دپارتمان = ownerName/ownerCode (ستون «کارشناس» M1 عین رجیستری PM تبریز)
 */

import type { PropertyBulkInput } from "@/core/repositories/interfaces";
import { TENANT_DB_VALUES } from "@/lib/tenants";
import type { JahatDepartment } from "./departments";
import type { JahatEstateV1, JahatEstateV2, JahatCategoryNodeV2 } from "./client";

/** تبدیل امن به عدد (رشته/عدد فارسی یا لاتین → number | null) */
export function toNum(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    // ارقام فارسی/عربی → لاتین (قانون یکسان‌سازی ورودی — الگوی normalize-input)
    const fa = v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[,٬]/g, "")
      .trim();
    const n = Number(fa);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** طبقهٔ متن («۱ و ۲» / «۱۲») → اولین عدد (ستون floor عددی است) */
export function parseFloor(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const fa = v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
    const m = fa.match(/\d+/);
    if (m) return Number(m[0]);
  }
  return null;
}

/** آواتار مشاور — avatar ممکن است رشته یا {url} باشد (لهجه‌های دوگانه) */
export function adviserAvatarUrl(avatar: unknown): string | null {
  if (typeof avatar === "string" && avatar.startsWith("http")) return avatar;
  if (avatar && typeof avatar === "object" && "url" in avatar) {
    const u = (avatar as { url?: unknown }).url;
    return typeof u === "string" && u.startsWith("http") ? u : null;
  }
  return null;
}

/** شمار تصاویر آگهی از آرایهٔ files (ستون imageCount) */
export function filesCount(files: unknown): number | null {
  if (Array.isArray(files)) return files.length;
  return null;
}

/** DIR-M1-DEPT-001 (ثانیاً · دستور مالک: «اطلاعات ستون مالک و آدرس برای تمام
 *  دپارتمان‌ها به هر طریق ممکن»): آدرس آذربالمل از زنجیرهٔ موقعیت خود منبع —
 *  approximateAddress خام (وقتی پر است) وگرنه «منطقه، محله» از categoryTree
 *  (هر دو دادهٔ عین منبع‌اند — صفر جعل؛ شواهد زنده: approximateAddress در ۲۲۰۳
 *  از ۲۲۱۴ رکورد فهرست تهی است و زنجیره [منطقه، محله] همیشه موجود است). */
export function v1LocationAddress(
  approximateAddress: string | null | undefined,
  region: string | null,
  neighborhood: string | null,
): string | null {
  const direct = approximateAddress?.trim();
  if (direct) return direct;
  const parts = [region?.trim(), neighborhood?.trim()].filter(Boolean) as string[];
  return parts.length > 0 ? parts.join("، ") : null;
}

/* ═══════════════════════════ زنجیرهٔ دستهٔ v2 → (دسته‌بندی، نوع ملک، منطقه، محله) ═══════════════════════════ */

export interface CategoryDerived {
  tradeTypeName: string | null; // «فروش/رهن و اجاره/پیش فروش/مشارکت در ساخت»
  propertyTypeName: string | null; // «آپارتمان/ویلا/...»
  areaName: string | null; // منطقه (level 3 · isRegion)
  lineName: string | null; // محله (level 4 · isRegion)
  categoryId: string | null;
}

/** v2 — زنجیرهٔ parents + خود گره؛ نام‌ها عین منبع فارسی‌اند (صفر ترجمه) */
export function deriveCategoryV2(cat: JahatCategoryNodeV2 | null | undefined): CategoryDerived {
  const chain: JahatCategoryNodeV2[] = [];
  if (cat?.parents && Array.isArray(cat.parents)) chain.push(...cat.parents);
  if (cat) chain.push(cat);
  const pick = (fn: (n: JahatCategoryNodeV2) => boolean): JahatCategoryNodeV2 | null => {
    for (let i = chain.length - 1; i >= 0; i--) if (fn(chain[i] ?? {})) return chain[i];
    return null;
  };
  return {
    tradeTypeName: chain[0]?.name ?? null,
    propertyTypeName: pick((n) => (n.level ?? -1) === 2)?.name ?? pick((n) => Boolean(n.propertyType))?.name ?? null,
    areaName: pick((n) => (n.level ?? -1) === 3)?.name ?? null,
    lineName: pick((n) => (n.level ?? -1) === 4)?.name ?? null,
    categoryId: cat?.id ?? null,
  };
}

/** v1 — categoryTree آرایهٔ خطی [دسته‌بندی، دستهٔ اصلی، نوع ملک، منطقه، محله]؛ leaf خود category
 *  DIR-M1-DEPT-001 (ثانیاً · دستور مالک: استخراج آدرس به هر طریق ممکن — شواهد زندهٔ
 *  ۱۴۰۵/۰۹/۲۲: getList آذرملک ۵ سطح دارد — المان چهارم = منطقه و المان پنجم = محله؛
 *  پیش از این المان پنجم (محله — مثل «زعفرانیه»/«خیابان معلم») دور ریخته می‌شد!) */
export function deriveCategoryV1(
  tree: Array<{ name?: string | null }> | null | undefined,
  leafName?: string | null,
): CategoryDerived {
  const t = Array.isArray(tree) ? tree.map((n) => (n?.name ?? "").trim()).filter(Boolean) : [];
  return {
    tradeTypeName: t[0] ?? null,
    propertyTypeName: t[2] ?? null,
    areaName: t[3] ?? t[t.length - 1] ?? null, // آذرملک: المان چهارم = منطقه (سقوط به آخرین گره در زنجیرهٔ سه‌سطحی)
    lineName: t[4] ?? leafName?.trim() ?? null, // DIR-M1-DEPT-001: المان پنجم = محله — دیگر دور ریخته نمی‌شود
    categoryId: null,
  };
}

/* ═══════════════════════════ آگهی v2 → PropertyBulkInput ═══════════════════════════ */

export function mapEstateV2ToProperty(dept: JahatDepartment, e: JahatEstateV2): PropertyBulkInput {
  const cat = deriveCategoryV2(e.category);
  const adviser = Array.isArray(e.advisers) && e.advisers.length > 0 ? e.advisers[0] : null;
  const adviserName = adviser
    ? [adviser.firstName ?? "", adviser.lastName ?? ""].join(" ").trim() || null
    : null;
  const adviserCode =
    adviser && adviser.userCode !== undefined && adviser.userCode !== null ? String(adviser.userCode) : null;
  return {
    id: String(e.id),
    propertyCode: `${dept.codePrefix}${e.estateCode}`,
    tenantId: TENANT_DB_VALUES[dept.key],
    // CONSTITUTION-2.1 · قانون ۱۹ — updated_at مبدا (جهات) → دروازهٔ برنده در تصادم
    armUpdatedAt: e.updatedAt ? new Date(e.updatedAt) : null,
    title: e.title ?? null,
    status: null, // وضعیت ده‌حالتهٔ ARM برای دپارتمان معنا ندارد — «—» صادقانه
    ownerCode: adviserCode ? `${dept.codePrefix}${adviserCode}` : null,
    ownerName: adviserName,
    areaName: cat.areaName,
    lineName: cat.lineName,
    address: e.approximateAddress?.trim() || null,
    propertyTypeId: cat.categoryId,
    propertyTypeName: cat.propertyTypeName,
    tradeTypeId: null,
    tradeTypeName: cat.tradeTypeName,
    price: toNum(e.totalPrice),
    pricePerMeter: toNum(e.metragePrice),
    meterage: toNum(e.metrage),
    rooms: toNum(e.roomCount),
    floor: parseFloor(e.floor),
    buildYear: toNum(e.buildYear),
    description: e.description?.trim() || null,
    ownerMobile: null, // موبایل مالک در API عمومی نیست — هرگز موبایل کارشناس جا نمی‌زنیم
    createdAt: e.createdAt ? new Date(e.createdAt) : null,
    // لایه ۱ حقیقت (raw)
    rawPrice: e.totalPrice !== undefined && e.totalPrice !== null ? String(e.totalPrice) : null,
    rawArea: e.metrage !== undefined && e.metrage !== null ? String(e.metrage) : null,
    // ستون‌های تازه (PN-002)
    isRental: toNum(e.rahnPrice) !== null || toNum(e.ejarePrice) !== null ? true : null,
    depositPrice: toNum(e.rahnPrice),
    rentPrice: toNum(e.ejarePrice),
    imageCount: filesCount(e.files),
    viewCount: null,
    stateName: null,
    cityName: "تبریز",
    publicUrl: `${dept.website}/listings/${e.id}`,
    // PN-087 — provenance: دپارتمان + کسب‌وکار عین منبع + برچسب اتمی (دادهٔ کامل از API)
    armBranchTitle: dept.fa,
    detailsJson: JSON.stringify([
      { label: "دپارتمان", value: dept.fa },
      { label: "منبع", value: `${dept.website} (پلتفرم جهات)` },
      { label: "کارشناس", value: adviserName ?? "—" },
      ...(adviserCode ? [{ label: "کد کارشناس", value: adviserCode }] : []),
    ]),
  };
}

/* ═══════════════════════════ آگهی v1 (آذرملک) → PropertyBulkInput ═══════════════════════════ */

export function mapEstateV1ToProperty(dept: JahatDepartment, e: JahatEstateV1): PropertyBulkInput {
  const cat = deriveCategoryV1(e.categoryTree, e.category?.name);
  // DIR-M1-DEPT-001 (ثانیاً) — آدرس از زنجیرهٔ موقعیت خود منبع (approximateAddress || منطقه، محله)
  const address = v1LocationAddress(e.approximateAddress, cat.areaName, cat.lineName);
  return {
    id: String(e.id),
    propertyCode: `${dept.codePrefix}${e.estateCode}`,
    tenantId: TENANT_DB_VALUES[dept.key],
    // آذرملک getList updatedAt ندارد — دروازهٔ قانون ۱۹ خاموش (رفتار میراثی)؛
    // غنی‌سازی لایه ۲ (estate/get) updatedAt واقعی را در وصلهٔ عمق می‌نویسد.
    armUpdatedAt: null,
    title: e.title ?? null,
    status: null,
    ownerCode: null, // کارشناس فقط در جزئیات است — وصلهٔ عمق پرش می‌کند
    ownerName: null,
    areaName: cat.areaName,
    lineName: cat.lineName,
    // DIR-M1-DEPT-001 (ثانیاً) — آدرس: approximateAddress خام وگرنه «منطقه، محله» (دادهٔ عین منبع)
    address,
    propertyTypeId: e.category?.id ?? null,
    propertyTypeName: cat.propertyTypeName,
    tradeTypeId: null,
    tradeTypeName: cat.tradeTypeName,
    price: toNum(e.totalPrice),
    pricePerMeter: toNum(e.metragePrice),
    meterage: toNum(e.metrage),
    rooms: toNum(e.roomCount),
    floor: parseFloor(e.floor),
    buildYear: toNum(e.buildYear),
    description: e.description?.trim() || null,
    ownerMobile: null,
    createdAt: e.createdAt ? new Date(e.createdAt) : null,
    rawPrice: e.totalPrice !== undefined && e.totalPrice !== null ? String(e.totalPrice) : null,
    rawArea: e.metrage !== undefined && e.metrage !== null ? String(e.metrage) : null,
    isRental: toNum(e.rahnPrice) !== null && toNum(e.rahnPrice) !== 0 ? true : null,
    depositPrice: toNum(e.rahnPrice),
    rentPrice: toNum(e.ejarePrice),
    imageCount: filesCount(e.files),
    viewCount: toNum(e.viewCount),
    stateName: null,
    cityName: "تبریز",
    publicUrl: null, // آذرملک لینک عمومی پایدار فایل ندارد (سامانه جست‌وجو محور است)
    // PN-087 — provenance: دپارتمان + کسب‌وکار عین منبع (برچسب اتمی در عمق کامل می‌شود)
    armBranchTitle: dept.fa,
    detailsJson: JSON.stringify([
      { label: "دپارتمان", value: dept.fa },
      { label: "منبع", value: `${dept.website} (پلتفرم جهات)` },
    ]),
  };
}

/* ═══════════════════════════ وصلهٔ عمق آذرملک (estate/get) — غنی‌سازی لایه ۲ ═══════════════════════════ */

/** وصلهٔ غیرتهی از جزئیات — فقط فیلدهای تازه/عمیق (کارشناس/آدرس/محله)
 *  DIR-M1-DEPT-001 (ثانیاً · دستور مالک: «اطلاعات ستون مالک و آدرس برای تمام دپارتمان‌ها
 *  به هر طریق ممکن»): جزئیات estate/get آذربالمل زنجیرهٔ موقعیت را با خود می‌آورد —
 *  allParents[0] = منطقه و category = محلهٔ برگ؛ وصله اکنون منطقه/محله/آدرس را
 *  هم پر می‌کند (approximateAddress خام یا «منطقه، محله» — عین منبع، صفر جعل). */
export function mapEstateV1DetailPatch(dept: JahatDepartment, d: JahatEstateV1): {
  patch: Record<string, unknown>;
  adviserPhone: string | null;
  adviserName: string | null;
  dealType: string | null;
  updatedAt: Date | null;
} {
  const adviser = d.adviser ?? null;
  const adviserName = adviser
    ? [adviser.firstName ?? "", adviser.lastName ?? ""].join(" ").trim() || null
    : null;
  const patch: Record<string, unknown> = {};
  if (adviserName) patch.ownerName = adviserName;
  if (adviser?.phoneNumber) patch.ownerCode = `${dept.codePrefix}adv-${adviser.phoneNumber}`;
  // DIR-M1-DEPT-001 (ثانیاً) — موقعیت از جزئیات: allParents[0] = منطقه · category = محله
  const region = d.allParents?.[0]?.name?.trim() || null;
  const neighborhood = d.category?.name?.trim() || null;
  if (region) patch.areaName = region;
  if (neighborhood) patch.lineName = neighborhood;
  const detailAddress = v1LocationAddress(d.approximateAddress, region, neighborhood);
  if (detailAddress) patch.address = detailAddress;
  if (d.roomCount !== undefined && d.roomCount !== null) patch.rooms = toNum(d.roomCount);
  if (d.floorCount !== undefined && d.floorCount !== null) patch.floor = parseFloor(d.floor);
  if (d.viewCount !== undefined && d.viewCount !== null) patch.viewCount = toNum(d.viewCount);
  if (d.description && d.description.trim()) patch.description = d.description.trim();
  if (d.totalPrice !== undefined && d.totalPrice !== null) {
    patch.price = toNum(d.totalPrice);
    patch.rawPrice = String(d.totalPrice);
  }
  if (d.metragePrice !== undefined && d.metragePrice !== null) patch.pricePerMeter = toNum(d.metragePrice);
  if (d.rahnPrice !== undefined && d.rahnPrice !== null) patch.depositPrice = toNum(d.rahnPrice);
  if (d.ejarePrice !== undefined && d.ejarePrice !== null) patch.rentPrice = toNum(d.ejarePrice);
  if (Array.isArray(d.files)) patch.imageCount = d.files.length;
  // DIR-COUNCIL-VERIFY-2026-12-25 (گام ۳-د) — تاریخ ثبت واقعی از جزئیات estate/get:
  // منبع v1 آذرملک createdAt را فقط در اندپوینت جزئیات می‌دهد (نه فهرست)؛ وصلهٔ
  // عمق اکنون تاریخ ثبت را هم می‌نویسد (منبع صاحب داده — قانون ۱۹).
  if (d.createdAt) {
    const created = new Date(d.createdAt);
    if (!Number.isNaN(created.getTime())) patch.createdAt = created;
  }
  return {
    patch,
    adviserPhone: adviser?.phoneNumber ?? null,
    adviserName,
    dealType: d.category?.dealType ?? null,
    updatedAt: d.updatedAt ? new Date(d.updatedAt) : null,
  };
}
