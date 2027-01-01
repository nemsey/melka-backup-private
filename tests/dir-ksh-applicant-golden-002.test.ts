/**
 * dir-ksh-applicant-golden-002.test.ts — گاردهای شاهکار طلایی متقاضی KSH
 * ---------------------------------------------------------------------------
 * DIR-KSH-APPLICANT-GOLDEN-002 (گام دوم مالک · ۲۰۲۶-۱۲-۳۰):
 *   «در فهرست درخواست دپارتمان KSH فقط ۲۷٪ درخواست‌ها شامل اطلاعات متقاضی
 *   می‌باشد… به هر طریق ممکن با کشفیات طلایی جدید اطلاعات متقاضی را
 *   (همانند استخراج اطلاعات مالک در فهرست آگهی) استخراج کن.»
 *
 * کشف طلایی جدید (پروب زنده ۲۰۲۶-۱۲-۳۰):
 *   · clientEstateRequest/get?requestId → userId + user.phoneNumber + نام متقاضی
 *   · crm/getRelatedEstates?requestId → relations.owners (پیوند شناسهٔ یکتا)
 *
 * گاردها:
 *   §۱ — پارسر خالص parseCerDetail (userId · PANEL-null-phone · نام · گارد نقش)
 *   §۲ — پیوند مالکان: parseRelatedOwners + joinOwnerMobile (یکتا/تعارض/بی‌شاهد)
 *   §۳ — گاردهای قانون: سوگیری (isApplicantBiased) · نام (cerUserFullName)
 *   §۴ — سیم‌کشی چرخه: متقاضی‌یاب عمیق قبل از پیوند UUID در orchestrator
 *   §۵ — قانون ۴ + provenance در وصله (سورس‌اسکن)
 */

import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";

import {
  parseCerDetail,
  parseCerAreas,
  parseRelatedOwners,
  joinOwnerMobile,
  isApplicantBiased,
  cerUserFullName,
  type CerDetail,
  type CerUserBlock,
} from "@/lib/integrations/jahat/applicant-deep-resolve";

const SRC = "/home/z/my-project/src";
const DEEP_SRC = readFileSync(`${SRC}/lib/integrations/jahat/applicant-deep-resolve.ts`, "utf8");
const ORCH_SRC = readFileSync(`${SRC}/lib/integrations/jahat/orchestrator.ts`, "utf8");

/** پاسخ عین شاهد زندهٔ پروب ۲۰۲۶-۱۲-۳۰ (uuid=842e1cf5… · آقای نظامی · PANEL) */
const CER_PANEL_PAYLOAD = {
  message: "اطلاعات با موفقیت ارسال شد",
  data: {
    requestResult: {
      estateRequest: {
        id: "842e1cf5-be5e-40f7-bca3-20adec6963f9",
        userId: "e59f4ecc-b076-4f6f-a94f-d1cbbfab4423",
        creatorId: "abe4955d-4eaf-4191-b02a-043d68f7d56a",
        advisorId: "abe4955d-4eaf-4191-b02a-043d68f7d56a",
        title: "خرید آپارتمان مسکونی در ائل گلی و الهی پرست",
        user: { id: "e59f4ecc-b076-4f6f-a94f-d1cbbfab4423", userCode: 3262, firstName: "آقای", lastName: "نظامی", phoneNumber: null },
      },
    },
  },
};

/** پاسخ getRelatedEstates — الگوی شاهد زنده (estate + relations.owners) */
const RELATED_ESTATES_PAYLOAD = {
  message: "لیست ملک‌های مرتبط با موفقیت دریافت شد",
  data: {
    data: [
      {
        estate: { id: "d3ea32df-d567-4475-86e1-4f85e68250e5", title: "فروش آپارتمان 58 متر" },
        relations: {
          owners: [
            { id: "e59f4ecc-b076-4f6f-a94f-d1cbbfab4423", firstName: "آقای", lastName: "نظامی", phoneNumber: "09141234567" },
            { id: "11111111-2222-3333-4444-555555555555", firstName: "خانم", lastName: "دیگری", phoneNumber: "09351112233" },
          ],
          advisers: [{ id: "abe4955d-4eaf-4191-b02a-043d68f7d56a", phoneNumber: "09900000000" }],
        },
      },
      { estate: { id: "ffffffff-eeee-dddd-cccc-bbbbbbbbbbbb" }, relations: { owners: [] } },
    ],
  },
};

/* ==========================================================================
 * §۱ — پارسر جزئیات درخواست
 * ========================================================================== */

describe("DIR-KSH-APPLICANT-GOLDEN-002 · §۱ — parseCerDetail", () => {
  test("۱-الف) پاسخ کامل PANEL → userId + نام + موبایل مخفی صادقانه null", () => {
    const d = parseCerDetail(CER_PANEL_PAYLOAD);
    expect(d).not.toBeNull();
    expect(d!.requestId).toBe("842e1cf5-be5e-40f7-bca3-20adec6963f9");
    expect(d!.user.userId).toBe("e59f4ecc-b076-4f6f-a94f-d1cbbfab4423");
    expect(d!.user.firstName).toBe("آقای");
    expect(d!.user.lastName).toBe("نظامی");
    expect(d!.user.phoneNumber).toBeNull();
    expect(d!.user.userCode).toBe(3262);
    expect(d!.advisorId).toBe("abe4955d-4eaf-4191-b02a-043d68f7d56a");
    expect(d!.creatorId).toBe("abe4955d-4eaf-4191-b02a-043d68f7d56a");
  });

  test("۱-ب) درخواست سایت — موبایل مستقیم عین منبع (پلهٔ ۱ cer-direct)", () => {
    const d = parseCerDetail({
      data: { requestResult: { estateRequest: { id: "r1", userId: "u1", user: { id: "u1", firstName: "خانم", lastName: "یوسفی", phoneNumber: "۰۹۱۴۱۱۵۲۹۳۴" } } } },
    });
    expect(d!.user.phoneNumber).toBe("09141152934"); // ارقام فارسی نرمال می‌شوند
  });

  test("۱-پ) ساختار نامعتبر/خالی → null صادقانه", () => {
    expect(parseCerDetail(null)).toBeNull();
    expect(parseCerDetail({})).toBeNull();
    expect(parseCerDetail({ data: { requestResult: { estateRequest: {} } } })).toBeNull();
    expect(parseCerDetail({ data: {} })).toBeNull();
  });

  test("۱-ت) موبایل غیرایرانی → null (نه رشتهٔ خام — قانون پاک‌سازی)", () => {
    const d = parseCerDetail({
      data: { requestResult: { estateRequest: { id: "r2", user: { id: "u2", phoneNumber: "not-a-phone" } } } },
    });
    expect(d!.user.phoneNumber).toBeNull();
  });

  test("۱-ث) پلأً ۰ — parseCerAreas: مناطق هدف از categories (عین شاهد زنده)", () => {
    const payload = {
      data: {
        requestResult: {
          estateRequest: {
            id: "r3",
            categories: [
              { id: "c1", name: "ائل گلی", isRegion: true, level: 3 },
              { id: "c2", name: "الهی پرست", isRegion: true, level: 3 },
              { id: "c3", name: "  ", isRegion: true }, // خالی — کنار
              { id: "c4", name: "ائل گلی", isRegion: true }, // تکرار — یک‌بار
            ],
          },
        },
      },
    };
    expect(parseCerAreas(payload)).toEqual(["ائل گلی", "الهی پرست"]);
  });

  test("۱-ج) parseCerAreas — نبود categories/ساختار خراب → آرایهٔ خالی صادقانه", () => {
    expect(parseCerAreas(null)).toEqual([]);
    expect(parseCerAreas({})).toEqual([]);
    expect(parseCerAreas({ data: { requestResult: { estateRequest: { categories: "نه-آرایه" } } } })).toEqual([]);
    expect(parseCerAreas({ data: { requestResult: { estateRequest: {} } } })).toEqual([]);
  });
});

/* ==========================================================================
 * §۲ — پیوند مالکان املاک مرتبط (شناسهٔ یکتا — صفر حدس نامی)
 * ========================================================================== */

describe("DIR-KSH-APPLICANT-GOLDEN-002 · §۲ — پیوند مالک مرتبط", () => {
  test("۲-الف) parseRelatedOwners — مالکان uuid-دار از همهٔ ردیف‌ها", () => {
    const owners = parseRelatedOwners(RELATED_ESTATES_PAYLOAD);
    expect(owners.length).toBe(2);
    expect(owners[0]).toEqual({ uuid: "e59f4ecc-b076-4f6f-a94f-d1cbbfab4423", mobile: "09141234567" });
    expect(owners[1]).toEqual({ uuid: "11111111-2222-3333-4444-555555555555", mobile: "09351112233" });
  });

  test("۲-ب) parseRelatedOwners — مشاوران (advisers) هرگز مالک شمرده نمی‌شوند", () => {
    const owners = parseRelatedOwners(RELATED_ESTATES_PAYLOAD);
    expect(owners.some((o) => o.uuid === "abe4955d-4eaf-4191-b02a-043d68f7d56a")).toBe(false);
  });

  test("۲-پ) joinOwnerMobile — پیوند یکتا حل می‌شود", () => {
    const owners = parseRelatedOwners(RELATED_ESTATES_PAYLOAD);
    expect(joinOwnerMobile("e59f4ecc-b076-4f6f-a94f-d1cbbfab4423", owners)).toBe("09141234567");
  });

  test("۲-ت) joinOwnerMobile — تعارض دو موبایل برای همان uuid = مبهم = null (قانون ۱۶)", () => {
    const owners = [
      { uuid: "u1", mobile: "09141110000" },
      { uuid: "u1", mobile: "09142220000" },
    ];
    expect(joinOwnerMobile("u1", owners)).toBeNull();
  });

  test("۲-ث) joinOwnerMobile — userId غایب از مالکان یا تهی → null", () => {
    const owners = parseRelatedOwners(RELATED_ESTATES_PAYLOAD);
    expect(joinOwnerMobile(null, owners)).toBeNull();
    expect(joinOwnerMobile("zzz-not-there", owners)).toBeNull();
    expect(joinOwnerMobile("u1", [])).toBeNull();
  });
});

/* ==========================================================================
 * §۳ — گاردهای قانون (سوگیری · نام)
 * ========================================================================== */

describe("DIR-KSH-APPLICANT-GOLDEN-002 · §۳ — گاردهای سوگیری و نام", () => {
  test("۳-الف) متقاضی = ثبت‌کننده/مشاور خود درخواست → رد (کارشناس ≠ متقاضی)", () => {
    // شاهد زندهٔ پروب: userId متقاضی «آقای نظامی» متفاوت از advisorId/creatorId کارشناس — سالم
    const base = parseCerDetail(CER_PANEL_PAYLOAD)!;
    expect(isApplicantBiased(base)).toBe(false);
    // سناریوی سوگیری: همان userId در نقش مشاور/ثبت‌کننده → رد قطعی
    const biasedAsAdvisor: CerDetail = { ...base, advisorId: base.user.userId };
    expect(isApplicantBiased(biasedAsAdvisor)).toBe(true);
    const biasedAsCreator: CerDetail = { ...base, creatorId: base.user.userId };
    expect(isApplicantBiased(biasedAsCreator)).toBe(true);
  });

  test("۳-ب) cerUserFullName — «آقای» + «نظامی» → «آقای نظامی»", () => {
    const user: CerUserBlock = { userId: "u", firstName: "آقای", lastName: "نظامی", phoneNumber: null, userCode: 1 };
    expect(cerUserFullName(user)).toBe("آقای نظامی");
    expect(cerUserFullName({ userId: "u", firstName: null, lastName: "نام‌خانوادگی‌تنها", phoneNumber: null, userCode: null })).toBe("نام‌خانوادگی‌تنها");
    expect(cerUserFullName({ userId: "u", firstName: null, lastName: null, phoneNumber: null, userCode: null })).toBeNull();
  });
});

/* ==========================================================================
 * §۴ — سیم‌کشی چرخه Worker
 * ========================================================================== */

describe("DIR-KSH-APPLICANT-GOLDEN-002 · §۴ — سیم‌کشی چرخه", () => {
  test("۴-الف) متقاضی‌یاب عمیق در چرخهٔ جهات v2 فعال است", () => {
    expect(ORCH_SRC).toContain("runGoldenApplicantDeepResolve");
    expect(ORCH_SRC).toContain("applicant-deep-resolve");
  });

  test("۴-ب) ترتیب حلقه‌ها: متقاضی‌یاب عمیق مقدم بر پیوند UUID (تغذیهٔ دفترچهٔ تازه)", () => {
    const deepIdx = ORCH_SRC.indexOf("runGoldenApplicantDeepResolve");
    const joinIdx = ORCH_SRC.indexOf("runGoldenApplicantUuidJoin");
    expect(deepIdx).toBeGreaterThan(-1);
    expect(joinIdx).toBeGreaterThan(deepIdx);
  });

  test("۴-پ) هر دو اندپوینت طلایی جدید در ماژول صدا زده می‌شوند", () => {
    expect(DEEP_SRC).toContain("/api/v1/clientEstateRequest/get");
    expect(DEEP_SRC).toContain("/api/v1/crm/getRelatedEstates");
  });

  test("۴-ت) پلأً ۰ — وصلهٔ مناطق (cer_areas) در نردبان هست؛ سوخت مثلث‌بندی پایین‌دست", () => {
    expect(DEEP_SRC).toContain('lastModifiedBy: "cer_areas"');
    expect(DEEP_SRC).toContain("parseCerAreas(det.data)");
    expect(DEEP_SRC).toContain("!existingAreas?.areaNamesJson"); // قانون ۴ — فقط خانهٔ خالی
  });

  test("۴-ث) پیوند نقشهٔ مالکان سراسری uuid-join (صفر فراخوانی) در نردبان هست", () => {
    expect(DEEP_SRC).toContain("goldenApplicantJoinJobId"); // خواندن checkpoint پیوند UUID
    expect(DEEP_SRC).toContain("globalOwnerMap.get(storedUserId)"); // مسیر سریع محلی (armCustomerId)
    expect(DEEP_SRC).toContain("globalOwnerMap.get(userId)"); // مسیر پس از جزئیات
  });

  test("۴-ج) ذخیرهٔ شناسهٔ یکتای متقاضی (armCustomerId) — پیوند‌های آینده بدون فراخوانی", () => {
    expect(DEEP_SRC).toContain("armCustomerId: detail.user.userId");
    expect(DEEP_SRC).toContain("select: { id: true, requestCode: true, customerName: true, armCustomerId: true }");
  });
});

/* ==========================================================================
 * §۵ — قانون ۴ + provenance (سورس‌اسکن وصله)
 * ========================================================================== */

describe("DIR-KSH-APPLICANT-GOLDEN-002 · §۵ — وصلهٔ قانون‌مند", () => {
  test("۵-الف) قانون ۴ — خانهٔ متقاضی پر هرگز بازنویسی نمی‌شود", () => {
    expect(DEEP_SRC).toContain("existing.customerMobile) return false");
  });

  test("۵-ب) provenance کامل — lastModifiedBy + fieldChanges با kind=derive", () => {
    expect(DEEP_SRC).toContain('lastModifiedBy: source');
    expect(DEEP_SRC).toContain('applicantDeriveChange("customerMobile"');
    expect(DEEP_SRC).toContain('applicantDeriveChange("customerName"');
  });

  test("۵-پ) منابع ثابت: cer_direct · related_owner_join · cer_name (قابل تفکیک و بازپس‌گیری)", () => {
    expect(DEEP_SRC).toContain('"cer_direct"');
    expect(DEEP_SRC).toContain('"related_owner_join"');
    expect(DEEP_SRC).toContain('"cer_name"');
  });

  test("۵-ت) قانون ۲۰ — هر اجرا AuditLog + SyncJobState شاهد می‌گیرد", () => {
    expect(DEEP_SRC).toContain("GOLDEN_APPLICANT_DEEP_RESOLVE");
    expect(DEEP_SRC).toContain("applicantDeepResolveJobId");
  });

  test("۵-ث) گارد رجیستری کارشناسان — موبایل حل‌شده هرگز کارشناس همان دپارتمان نیست", () => {
    expect(DEEP_SRC).toContain("expertMobiles.has(");
  });
});
