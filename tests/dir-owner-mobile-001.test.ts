/**
 * تست‌های رگرسیون DIR-OWNER-MOBILE-001 (دستور مالک ۱۴۰۵/۰۹/۲۲ — «شاهکار»)
 * ------------------------------------------------------
 * گام اول: بینش «اطلاعات مالک و آدرس تکمیل‌شده» به دو بینش مستقل تبدیل شد:
 *   «اطلاعات مالک» (نام + موبایل) و «آدرس تکمیل‌شده» — پنج KPI کارت M1.
 * گام دوم: موتور «کشف زندهٔ موبایل مالک» دپارتمان‌های جهات (کلانشهر/رویال‌ملک/آذرملک)
 *   — روت owner-discovery + کارت تنظیمات + رفتار صادقانه (قانون ۱۶: صفر جعل).
 *
 * اجرا: bun test tests/dir-owner-mobile-001.test.ts
 */

import { beforeAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const TILES = "src/core/tiles/tiles";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

/* ═══════════ گام اول — تفکیک بینش در کاشی M1 ═══════════ */

describe("DIR-OWNER-INSIGHT-SPLIT-001 · گام اول — دو بینش مستقل", () => {
  test("۱-۱) صفحه M1: پنج KPI کارت — «اطلاعات مالک» و «آدرس تکمیل‌شده» مستقل شدند", () => {
    const page = read(`${TILES}/arm-listing/ArmListingsPage.tsx`);
    expect(page).toContain('label={"کل آگهی‌ها (چهار دپارتمان)"}');
    expect(page).toContain('label={"اطلاعات مالک"}');
    expect(page).toContain('label={"آدرس تکمیل‌شده"}');
    expect(page).toContain('label={"آگهی امروز"}');
    expect(page).toContain('label={"کارشناسان فعال"}');
    // بینش ترکیبی حذف شد (رندر زنده بررسی می‌شود — کامنت مستندسازی مجاز است)
    expect(page).not.toContain('label={"اطلاعات مالک و آدرس تکمیل‌شده"}');
    // grid پنج‌تایی
    expect(page).toContain("lg:grid-cols-5");
  });

  test("۱-۲) تفکیک چیپ‌ها: deptOwnerInfoBreakdown + deptAddressBreakdown (نه ترکیبی)", () => {
    const page = read(`${TILES}/arm-listing/ArmListingsPage.tsx`);
    expect(page).toContain("deptOwnerInfoBreakdown");
    expect(page).toContain("deptAddressBreakdown");
    expect(page).not.toContain("deptOwnerAddrBreakdown");
    // شمارش صادقانه: ownerComplete (نام+موبایل) و addressComplete (آدرس)
    expect(page).toContain("s.ownerComplete");
    expect(page).toContain("s.addressComplete");
  });

  test("۱-۳) ایجنت M1: دو بینش مستقل در متن و سنجه‌ها", () => {
    const agentSrc = read("src/core/agent/arm-listing-agent.ts");
    expect(agentSrc).toContain("بینش اطلاعات مالک");
    expect(agentSrc).toContain("بینش آدرس تکمیل‌شده");
    expect(agentSrc).toContain('{ label: "اطلاعات مالک", value:');
    expect(agentSrc).toContain('{ label: "آدرس تکمیل‌شده", value:');
    // ارجاع به مسیر کشف زنده
    expect(agentSrc).toContain("owner-discovery");
  });

  test("۱-۴) روت API فهرست: layer2 دو بُعد مستقل را نام می‌برد", () => {
    const route = read("src/app/api/crm/arm-catalog/listings/route.ts");
    expect(route).toContain("اطلاعات مالک (نام + موبایل) و آدرس دقیق");
  });
});

/* ═══════════ گام دوم — موتور کشف زندهٔ موبایل مالک ═══════════ */

describe("DIR-OWNER-MOBILE-001 · گام دوم — موتور کشف زنده", () => {
  const ENGINE = "src/lib/integrations/jahat/owner-discovery.ts";

  test("۲-۱) موتور: اندپوینت‌های کشف‌شدهٔ زنده (Swagger ۱۴۰۵/۰۹/۲۲) پیاده شده‌اند", () => {
    const engine = read(ENGINE);
    // v2 (کلانشهر/رویال‌ملک) — ورود + رجیستری مالکین + جزئیات آگهی
    expect(engine).toContain('"/api/v1/user/login"');
    expect(engine).toContain('"/api/v1/user/owner/getList"');
    expect(engine).toContain('"/api/v1/estate/get"');
    // v1 (آذرملک) — هدر authorization خام
    expect(engine).toContain('"/api/v1/admin/owner/getList"');
    expect(engine).toContain('"/api/v1/admin/estate/get"');
    expect(engine).toContain("Authorization");
  });

  test("۲-۲) روتهای API: مسیر رسمی + آینهٔ v1 وجود دارند", () => {
    expect(existsSync(join(ROOT, "src/app/api/crm/departments/owner-discovery/route.ts"))).toBe(true);
    expect(existsSync(join(ROOT, "src/app/api/v1/crm/departments/owner-discovery/route.ts"))).toBe(true);
    const route = read("src/app/api/crm/departments/owner-discovery/route.ts");
    expect(route).toContain("requireRole(request, \"OWNER\"");
    expect(route).toContain("discoverJahatDepartmentOwners");
    expect(route).toContain("discoverAllJahatDepartmentOwners");
    expect(route).toContain("readOwnerCoverage");
  });

  test("۲-۳) تنظیمات: کارت «کشف زندهٔ موبایل مالک» با اعتبارنامهٔ فرم", () => {
    const section = read(`${TILES}/settings/DepartmentsSection.tsx`);
    expect(section).toContain("data-owner-discovery-card");
    expect(section).toContain("کشف زندهٔ موبایل مالک");
    expect(section).toContain("/api/crm/departments/owner-discovery");
    // اعتبارنامه هرگز در DB ذخیره نمی‌شود — فقط حافظهٔ فرم
    expect(section).toContain("حافظهٔ فرم");
  });

  test("۲-۴) قانون ۴/۱۶: مپرها همچنان موبایل کارشناس را جا نمی‌زنند", () => {
    const mappers = read("src/lib/integrations/jahat/mappers.ts");
    expect(mappers).toContain("ownerMobile: null");
  });
});

/* ═══════════ رفتار واحد: نرمال‌سازی و تجزیهٔ دفاعی ═══════════ */

describe("DIR-OWNER-MOBILE-001 · واحد — نرمال‌سازی موبایل مالک", () => {
  test("۳-۱) normalizeOwnerMobile: قالب‌های متعدد → ۰۹… · نامعتبر → null", async () => {
    const { normalizeOwnerMobile } = await import("@/lib/integrations/jahat/owner-discovery");
    expect(normalizeOwnerMobile("09141234567")).toBe("09141234567");
    expect(normalizeOwnerMobile("989141234567")).toBe("09141234567");
    expect(normalizeOwnerMobile("+98 914 123 4567")).toBe("09141234567");
    expect(normalizeOwnerMobile("۰۹۱۴۱۲۳۴۵۶۷")).toBe("09141234567");
    expect(normalizeOwnerMobile(9141234567)).toBe("09141234567");
    expect(normalizeOwnerMobile("12345")).toBeNull();
    expect(normalizeOwnerMobile(null)).toBeNull();
    expect(normalizeOwnerMobile("")).toBeNull();
  });

  test("۳-۲) parseOwnerIdentity: نام کامل + موبایل از UserBaseDto/UserProfileDto", async () => {
    const { parseOwnerIdentity } = await import("@/lib/integrations/jahat/owner-discovery");
    const id = parseOwnerIdentity({ id: "u1", firstName: "علی", lastName: "رستمی", phoneNumber: "989141234567", userCode: 12 });
    expect(id.fullName).toBe("علی رستمی");
    expect(id.mobile).toBe("09141234567");
    expect(id.userId).toBe("u1");
    // fullName ترجیح دارد وقتی منبع فرستاده
    const id2 = parseOwnerIdentity({ fullName: "مینا کاویانی", phoneNumber: "09351112233" });
    expect(id2.fullName).toBe("مینا کاویانی");
    expect(id2.mobile).toBe("09351112233");
    expect(parseOwnerIdentity(null).mobile).toBeNull();
  });

  test("۳-۳) parseEstateIds: هر شکل رجیستری (آرایه/نقشه/فقط‌شمارش)", async () => {
    const { parseEstateIds } = await import("@/lib/integrations/jahat/owner-discovery");
    expect(parseEstateIds([{ id: "e1" }, { estateId: "e2" }, { estate: { id: "e3" } }])).toEqual(["e1", "e2", "e3"]);
    expect(parseEstateIds(["e1", "e2"])).toEqual(["e1", "e2"]);
    expect(parseEstateIds({ items: [{ id: "e9" }] })).toEqual(["e9"]);
    expect(parseEstateIds({ total: 5 })).toEqual([]); // فقط شمارش — صادقانه هیچ
    expect(parseEstateIds(null)).toEqual([]);
  });

  test("۳-۴) parseOwnerRegistryItem: نمای استاندارد + نمای تخت + نامعتبر", async () => {
    const { parseOwnerRegistryItem } = await import("@/lib/integrations/jahat/owner-discovery");
    const std = parseOwnerRegistryItem({ user: { firstName: "سارا", lastName: "ممدی", phoneNumber: "09141112222" }, estates: [{ id: "e1" }] });
    expect(std?.identity.mobile).toBe("09141112222");
    expect(std?.estateIds).toEqual(["e1"]);
    const flat = parseOwnerRegistryItem({ phoneNumber: "09143334444", firstName: "رضا", estates: ["e7"] });
    expect(flat?.identity.mobile).toBe("09143334444");
    expect(flat?.estateIds).toEqual(["e7"]);
    expect(parseOwnerRegistryItem({ user: { firstName: "بی‌موبایل" }, estates: [] })).toBeNull();
    expect(parseOwnerRegistryItem(null)).toBeNull();
  });

  test("۳-۵) parseOwnersFromEstateDetail: مسیرهای relations.owners (v2) و owners تخت (v1)", async () => {
    const { parseOwnersFromEstateDetail } = await import("@/lib/integrations/jahat/owner-discovery");
    const owners = parseOwnersFromEstateDetail({
      estate: { relations: { owners: [{ firstName: "مریم", lastName: "صادقی", phoneNumber: "09145556677" }] } },
    });
    expect(owners).toHaveLength(1);
    expect(owners[0].mobile).toBe("09145556677");
    // نمای تخت v1
    const v1Owners = parseOwnersFromEstateDetail({ owners: [{ firstName: "حسین", phoneNumber: "989141234567" }] });
    expect(v1Owners[0].mobile).toBe("09141234567");
    expect(parseOwnersFromEstateDetail({ title: "بدون مالک" })).toEqual([]);
  });
});

/* ═══════════ رفتار صادقانه: بی‌اعتبارنامه = بی‌جعل ═══════════ */

describe("DIR-OWNER-MOBILE-001 · صداقت داده (قانون ۱۶)", () => {
  beforeAll(() => {
    // env اعتبارنامه خالی — رفتار «نیازمند اعتبارنامه» باید صادقانه برگردد
    for (const k of [
      "MELK_DEPT_KSH_PHONE", "MELK_DEPT_KSH_PASSWORD", "MELK_DEPT_KSH_CODE", "MELK_DEPT_KSH_TOKEN",
      "MELK_DEPT_RML_PHONE", "MELK_DEPT_RML_PASSWORD", "MELK_DEPT_RML_CODE", "MELK_DEPT_RML_TOKEN",
      "MELK_DEPT_AZM_PHONE", "MELK_DEPT_AZM_PASSWORD", "MELK_DEPT_AZM_CODE", "MELK_DEPT_AZM_TOKEN",
    ]) delete process.env[k];
  });

  test("۴-۱) resolveJahatCredentials: بدون env/فرم → null (صادقانه)", async () => {
    const { resolveJahatCredentials } = await import("@/lib/integrations/jahat/owner-discovery");
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    expect(resolveJahatCredentials(JAHAT_DEPARTMENTS.kalanshahr, null)).toBeNull();
    expect(resolveJahatCredentials(JAHAT_DEPARTMENTS.royalmelk, {})).toBeNull();
  });

  test("۴-۲) resolveJahatCredentials: فرم درست re ساخته می‌شود", async () => {
    const { resolveJahatCredentials } = await import("@/lib/integrations/jahat/owner-discovery");
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const creds = resolveJahatCredentials(JAHAT_DEPARTMENTS.kalanshahr, { phoneNumber: "09141112233", password: "x" });
    expect(creds).not.toBeNull();
    expect(creds!.phoneNumber).toBe("09141112233");
    expect(creds!.password).toBe("x");
    // توکن مستقیم (آذرملک)
    const azm = resolveJahatCredentials(JAHAT_DEPARTMENTS.azarmelk, { token: "Bearer abc" });
    expect(azm!.token).toBe("Bearer abc");
  });

  test("۴-۳) discoverJahatDepartmentOwners: بی‌اعتبارنامه = ran:false + reason (صفر جعل)", async () => {
    const { discoverJahatDepartmentOwners } = await import("@/lib/integrations/jahat/owner-discovery");
    const stage = await discoverJahatDepartmentOwners(null, "kalanshahr", {});
    expect(stage.ran).toBe(false);
    expect(stage.reason).toBe("credentials-missing");
    expect(stage.recordsUpdated).toBe(0);
    expect(stage.ownersAtSource).toBe(0);
    // آذرملک بی‌توکن: reason متمایز
    const azm = await discoverJahatDepartmentOwners(null, "azarmelk", {});
    expect(azm.ran).toBe(false);
    expect(["credentials-missing", "token-missing"]).toContain(azm.reason ?? "");
    // دپارتمان نامعتبر
    const bad = await discoverJahatDepartmentOwners(null, "nope", {});
    expect(bad.ran).toBe(false);
    expect(bad.reason).toBe("unknown-department");
  });
});
