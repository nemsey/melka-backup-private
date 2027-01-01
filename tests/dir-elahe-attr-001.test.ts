/**
 * dir-elahe-attr-001.test.ts — گاردهای فراکامل «ریشه‌یابی و رفع سوگیری الهه عبدالهی»
 * ---------------------------------------------------------------------------
 * DIR-ELAHE-ATTR-001 (گام اول مالک · ۲۰۲۶-۱۲-۳۰):
 *   فهرست معاملات (M3) — تعداد زیادی کدملک/کددرخواست به اشتباه به نام «الهه عبدالهی»
 *   ثبت شده بود. ریشه: ۸۴۴/۸۹۱ معامله در ARM توسط او (کارشناس پشت‌صحنهٔ ثبت
 *   صورت‌وضعیت) ایجاد شده و fallback قبلی (tx-creator) نام او را به‌عنوان
 *   «کارشناس ثبت‌کنندهٔ آگهی/درخواست» زیر ~۴۶۰ کدملک و ~۵۵۱ کددرخواست می‌چسباند.
 *
 * گاردها:
 *   §۱ — پارسر خالص txPrimaryRealtorName (اولویت primary · پشتیبان اولین سهم · تهی)
 *   §۲ — نردبان غنی‌سازی: catalog > tx-realtor(مشاور معامله) > null صادقانه —
 *         و «هرگز» نام خالق معامله (tx-creator) به‌عنوان ثبت‌کننده نمی‌نشیند
 *   §۳ — سیم‌کشی UI: برچسب «مشاور معامله» + tooltip تفکیک‌شده + حذف tx-creator
 *   §۴ — سازگاری عقبه: parseTxCreatorFullName صادر مانده (گارد dir-m3-m2-azm)
 */

import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";

import { enrichTransactionRows, txPrimaryRealtorName, parseTxCreatorFullName } from "@/lib/melk-api/tx-enrichment";
import type { TxInfoLookup } from "@/lib/melk-api/tx-enrichment";

const SRC = "/home/z/my-project/src";
const TILE_SRC = readFileSync(`${SRC}/core/tiles/tiles/transactions-contracts/TransactionsTab.tsx`, "utf8");
const ENGINE_SRC = readFileSync(`${SRC}/lib/melk-api/tx-enrichment.ts`, "utf8");

const CREATOR_NAME = "الهه عبدالهی";
const DEAL_REALTOR = "مهدیه حدادی";

/** پاسخ خام صورت‌وضعیت — الگوی عین شاهد زندهٔ production (کد ۳۹۰۳۲) */
function rawInfoWith({ primary, secondary, creator }: { primary?: boolean; secondary?: boolean; creator: string }): string {
  return JSON.stringify({
    property: { _id: "678279d1679916cd2ac34a1b", title: "فروش ساختمان تجاری" },
    request: "683ad37ee996d67251eea7ac",
    status: "finished",
    creator: { identifier: { _id: "656adcdd4d2c1f197b093d07", fullName: creator } },
    ...(primary ? { primaryRealtorList: [{ realtor: { _id: "62559ae4f5a9139aa615ae99", fullName: DEAL_REALTOR }, realtorUnit: 40, confirmation: "confirm" }] } : {}),
    ...(secondary ? { secondaryRealtorList: [{ realtor: { _id: "aabb", fullName: "کارشناس ثانویه" }, realtorUnit: 10, confirmation: "wait" }] } : {}),
    buyerList: [{ fullName: "خریدار تستی" }],
    sellerList: [{ fullName: "فروشنده تستی" }],
  });
}

function txRow(id: string, propertyCode: string, requestCode: string) {
  return {
    id, contractDate: new Date("2026-06-01T00:00:00Z"), propertyCode, propertyCustomer: null,
    requestCode, requestCustomer: null, contractHolo: null, suggestedPropertyCount: 0, eventsCount: 0,
  };
}

/** سهم مشاوران عین mapTxInfoPayload (نقش‌ها: primary/secondary/shareholder) */
function sharesJson(withPrimary: boolean, withSecondary: boolean): string {
  const shares: Array<{ name: string; unitPercent: number; confirmation: string; role: string }> = [];
  if (withPrimary) shares.push({ name: DEAL_REALTOR, unitPercent: 40, confirmation: "confirm", role: "primary" });
  if (withSecondary) shares.push({ name: "کارشناس ثانویه", unitPercent: 10, confirmation: "wait", role: "secondary" });
  return JSON.stringify(shares);
}

function infoRow(txId: string, shares: string | null): TxInfoLookup {
  return {
    txId, contractType: "فروش", contractPrice: 13000000000000, rawContractPrice: "۱۳۰٬۰۰۰٬۰۰۰٬۰۰۰",
    buyerName: "خریدار تستی", buyerMobile: null, sellerName: "فروشنده تستی", sellerMobile: null,
    buyerListJson: null, sellerListJson: null, realtorSharesJson: shares,
    propertyTitle: "فروش ساختمان تجاری", propertyAddress: "روبروی شهرداری", status: "finished",
    documentDate: null, deliveryDate: null, businessId: null, comisionOfContract: null, taxOfContract: null,
  } as unknown as TxInfoLookup;
}

/* ==========================================================================
 * §۱ — پارسر خالص txPrimaryRealtorName
 * ========================================================================== */

describe("DIR-ELAHE-ATTR-001 · §۱ — txPrimaryRealtorName (مشاور اصلی معامله)", () => {
  test("۱-الف) اولین سهم نقش primary برمی‌گردد (نه ثانویه/سهام‌دار)", () => {
    expect(txPrimaryRealtorName(sharesJson(true, true))).toBe(DEAL_REALTOR);
  });

  test("۱-ب) نبود primary → پشتیبان صادقانه: اولین سهم هر نقش", () => {
    expect(txPrimaryRealtorName(sharesJson(false, true))).toBe("کارشناس ثانویه");
  });

  test("۱-پ) تهی/خالی/خراب → null (هرگز رشتهٔ خالی یا حدس)", () => {
    expect(txPrimaryRealtorName(null)).toBeNull();
    expect(txPrimaryRealtorName("[]")).toBeNull();
    expect(txPrimaryRealtorName("not-json")).toBeNull();
    expect(txPrimaryRealtorName(JSON.stringify([{ role: "primary" }]))).toBeNull(); // بی‌نام
    expect(txPrimaryRealtorName(undefined)).toBeNull();
  });

  test("۱-ت) نام با فاصله‌های اطراف trim می‌شود", () => {
    expect(txPrimaryRealtorName(JSON.stringify([{ name: `  ${DEAL_REALTOR}  `, role: "primary" }]))).toBe(DEAL_REALTOR);
  });
});

/* ==========================================================================
 * §۲ — نردبان غنی‌سازی (catalog > tx-realtor > null — هرگز tx-creator)
 * ========================================================================== */

describe("DIR-ELAHE-ATTR-001 · §۲ — نردبان ثبت‌کننده بدون سوگیری خالق معامله", () => {
  test("۲-الف) رجیستری موجود → catalog (تغییر رفتار پیشین حفظ می‌شود)", () => {
    const rows = enrichTransactionRows(
      [txRow("tx-a", "56101", "54754")],
      {
        owners: [], requesters: [], contracts: [], agencies: [],
        propertyRegistrars: [{ propertyCode: "56101", registrarCode: "950032", registrarName: "سید نعمت اله سیدی" }],
        requestRegistrars: [{ requestCode: "54754", registrarCode: null, registrarName: "جواد ستوده" }],
        txInfo: [infoRow("tx-a", sharesJson(true, false))],
      }
    );
    expect(rows[0].propertyRegistrarName).toBe("سید نعمت اله سیدی");
    expect(rows[0].propertyRegistrarSource).toBe("catalog");
    expect(rows[0].requestRegistrarName).toBe("جواد ستوده");
    expect(rows[0].requestRegistrarSource).toBe("catalog");
  });

  test("۲-ب) گم شدن رجیستری (حذف در مبدأ) + مشاور معامله → tx-realtor با نام مشاور اصلی", () => {
    const rows = enrichTransactionRows(
      [txRow("tx-b", "39032", "99999")],
      {
        owners: [], requesters: [], contracts: [], agencies: [],
        propertyRegistrars: [], requestRegistrars: [],
        txInfo: [infoRow("tx-b", sharesJson(true, true))],
      }
    );
    expect(rows[0].propertyRegistrarName).toBe(DEAL_REALTOR);
    expect(rows[0].propertyRegistrarSource).toBe("tx-realtor");
    expect(rows[0].requestRegistrarName).toBe(DEAL_REALTOR);
    expect(rows[0].requestRegistrarSource).toBe("tx-realtor");
  });

  test("۲-پ) 🔴 گارد سوگیری — خالق معامله (الهه عبدالهی) هرگز ثبت‌کننده نمی‌شود", () => {
    // معاملهٔ ثبت‌شدهٔ الهه، بدون رجیستری (رکورد آگهی/درخواست در مبدأ حذف) و
    // بدون مشاوران → ثبت‌کننده null صادقانه («—») — نه نام او (رفع کامل سوگیری)
    const rows = enrichTransactionRows(
      [txRow("tx-c", "39032", "29064")],
      {
        owners: [], requesters: [], contracts: [], agencies: [],
        propertyRegistrars: [], requestRegistrars: [],
        txInfo: [infoRow("tx-c", null)],
      }
    );
    expect(rows[0].propertyRegistrarName).toBeNull();
    expect(rows[0].propertyRegistrarSource).toBeNull();
    expect(rows[0].requestRegistrarName).toBeNull();
    expect(rows[0].requestRegistrarSource).toBeNull();
  });

  test("۲-ت) 🔴 گارد نادرستی تاریخی — نام خالق حتی وقتی مشاوران هم نیستند جای ثبت‌کننده نمی‌نشیند", () => {
    // این همان ردیفی است که پیش از DIR-ELAHE-ATTR-001 نام الهه را زیر کد
    // می‌چسباند (creator در rawInfoJson هست ولی دیگر خوانده نمی‌شود)
    const rows = enrichTransactionRows(
      [txRow("tx-d", "34981", "20758")],
      {
        owners: [], requesters: [], contracts: [], agencies: [],
        propertyRegistrars: [], requestRegistrars: [],
        txInfo: [{ ...infoRow("tx-d", null), rawInfoJson: rawInfoWith({ creator: CREATOR_NAME }) } as unknown as TxInfoLookup],
      }
    );
    expect(rows[0].propertyRegistrarName).not.toBe(CREATOR_NAME);
    expect(rows[0].requestRegistrarName).not.toBe(CREATOR_NAME);
  });

  test("۲-ث) منبع «tx-creator» از دامنهٔ registrarSource حذف شده (صفر کانال قدیم)", () => {
    expect(ENGINE_SRC).not.toContain(`"tx-creator"`);
  });
});

/* ==========================================================================
 * §۳ — سیم‌کشی UI (برچسب صادقانهٔ «مشاور معامله»)
 * ========================================================================== */

describe("DIR-ELAHE-ATTR-001 · §۳ — UI فهرست معاملات", () => {
  test("۳-الف) برچسب «مشاور معامله» برای منبع tx-realtor (تفکیک از ثبت‌کننده)", () => {
    expect(TILE_SRC).toContain(`t.propertyRegistrarSource === "tx-realtor"`);
    expect(TILE_SRC).toContain("مشاور معامله");
  });

  test("۳-ب) tooltip دلیل را می‌گوید: رکورد در مبدأ حذف شده + منبع صورت‌وضعیت", () => {
    expect(TILE_SRC).toContain("رکورد آگهی در مبدأ حذف شده است");
    expect(TILE_SRC).toContain("رکورد درخواست در مبدأ حذف شده است");
  });

  test("۳-پ) باقی‌ماندهٔ tx-creator در کاشی نیست (حذف کامل کانال قدیم)", () => {
    expect(TILE_SRC).not.toContain("tx-creator");
  });
});

/* ==========================================================================
 * §۴ — سازگاری عقبه
 * ========================================================================== */

describe("DIR-ELAHE-ATTR-001 · §۴ — سازگاری عقبه", () => {
  test("۴-الف) parseTxCreatorFullName صادر مانده (گارد dir-m3-m2-azm)", () => {
    expect(typeof parseTxCreatorFullName).toBe("function");
    expect(parseTxCreatorFullName(rawInfoWith({ creator: CREATOR_NAME }))).toBe(CREATOR_NAME);
  });

  test("۴-ب) خروجی enrichTransactionRows همیشه registrarSource معتبر دارد", () => {
    const rows = enrichTransactionRows(
      [txRow("tx-e", "", "")],
      { owners: [], requesters: [], contracts: [], agencies: [] }
    );
    const valid = new Set(["catalog", "tx-realtor", null]);
    expect(valid.has(rows[0].propertyRegistrarSource)).toBe(true);
    expect(valid.has(rows[0].requestRegistrarSource)).toBe(true);
  });
});
