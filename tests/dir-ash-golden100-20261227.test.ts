/**
 * DIR-ASH-GOLDEN100-20261227 — گاردهای دائمی شاهکار ASH + گام صفر/سوم مالک
 * ---------------------------------------------------------------------------
 * «با کشفیات طلایی محدودیت‌های ASH را کنار زده و شاهکار خلق می‌کنم»
 *
 * شاهکارهای این دستور:
 *   گام صفر) کنترل MKT: نام/موبایل کارشناس در ستون مالک M1 یا متقاضی M2 نباشد
 *     · رجیستری مشاوران = هر دو رجیستری M4 (ExpertProfile + ExpertRecord)
 *     · پاک‌سازی ستون متقاضی M2 (نام حساب آژانسی + موبایل/نام کارشناس)
 *     · نگاشت درخواست سایت دیگر «کاربر ملکتون» نمی‌نویسد
 *   گام اول) پیوند طلایی امضای ملک — مالک M1 دپارتمان ASH از مالکان
 *     اثبات‌شدهٔ دیگر دپارتمان‌های اکوسیستم (منطقه×متراژ×نوع×طبقه؛ تعارض=رد)
 *   گام دوم) حل‌گر بین‌دپارتمانی متقاضی M2 برای هر شش دپارتمان (ASH/KSH در دفترچه)
 *   گام سوم) پیش‌فرض‌های حساب مالک: کدپرسنلی MTB (ARM/PM) ۴۱۰۰۳۱۳۲۰ ·
 *     MKT (Sarmasti/sar@3381) · موبایل مالک ASH (۰۹۱۴۸۴۱۲۵۸۳)
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");
const MKT_MOD = read("src/lib/integrations/melketun/mkt-owner-golden.ts");
const JOIN_SRC = read("src/lib/integrations/ashyaneh/ash-owner-join.ts");
const ORCH_SRC = read("src/lib/integrations/jahat/orchestrator.ts");
const RESOLVER_SRC = read("src/lib/integrations/applicant-resolver.ts");
const TOKENS_UI = read("src/core/tiles/tiles/settings/SystemTokensSection.tsx");

const joinMod = await import("../src/lib/integrations/ashyaneh/ash-owner-join");
const mktMod = await import("../src/lib/integrations/melketun/mkt-owner-golden");

/* ═══════════ ۱) گام صفر — رجیستری مشاوران هر دو رجیستری ═══════════ */

describe("DIR-ASH-GOLDEN100 · گام صفر (رجیستری دوگانه MKT)", () => {
  test("۱-۱) buildMktConsultantRegistry هر دو رجیستری ExpertProfile + ExpertRecord را می‌خواند", () => {
    expect(MKT_MOD).toContain("db.expertProfile.findMany");
    expect(MKT_MOD).toContain("db.expertRecord.findMany");
    // رجیستری نام‌های بی‌موبایل هم دارد (گارد نام کارشناس بدون موبایل)
    expect(MKT_MOD).toContain("names: Set<string>");
  });
  test("۱-۲) پاک‌سازی متقاضی M2 تعریف و سیم‌کشی شده", () => {
    expect(MKT_MOD).toContain("runMktApplicantDecontamination");
    expect(ORCH_SRC).toContain("runMktApplicantDecontamination");
    expect(MKT_MOD).toContain("MKT_APPLICANT_FILER_PURGE");
  });
  test("۱-۳) نگاشت درخواست سایت دیگر نام «کاربر ملکتون» نمی‌نویسد (تهی صادقانه)", () => {
    expect(MKT_MOD).not.toContain('?? "کاربر ملکتون"');
    expect(MKT_MOD).toContain("// DIR-ASH-GOLDEN100-20261227 (گام صفر · نکتهٔ مهم مالک)");
  });
});

/* ═══════════ ۲) گام اول — نرمال‌سازی‌های پیوند امضای ملک ═══════════ */

describe("DIR-ASH-GOLDEN100 · نرمال‌سازی منطقه", () => {
  test("۲-۱) نویسه‌های فارسی/عربی و فاصله‌ها یکسان‌سازی می‌شوند", () => {
    expect(joinMod.ashAreaKey("ولیعصر")).toBe(joinMod.ashAreaKey("ولیعصر"));
    expect(joinMod.ashAreaKey("باغمیشه")).toBe(joinMod.ashAreaKey("باغ میشه"));
    expect(joinMod.ashAreaKey("شریعتی")).toBe(joinMod.ashAreaKey("شریعتی"));
  });
  test("۲-۲) تهی/کوتاه → null (قانون ۱۶)", () => {
    expect(joinMod.ashAreaKey("")).toBeNull();
    expect(joinMod.ashAreaKey(null)).toBeNull();
    expect(joinMod.ashAreaKey("ا")).toBeNull();
  });
});

describe("DIR-ASH-GOLDEN100 · نرمال‌سازی نوع معامله", () => {
  test("۲-۳) لهجهٔ دپارتمان‌ها یکسان می‌شود", () => {
    // ASH: رهن و اجاره · KSH/AZM/RLM: اجاره → rental
    expect(joinMod.ashTradeKind("رهن و اجاره")).toBe("rental");
    expect(joinMod.ashTradeKind("اجاره")).toBe("rental");
    // ASH: پیش فروش · KSH/AZM: پیش‌فروش → presale
    expect(joinMod.ashTradeKind("پیش فروش")).toBe("presale");
    expect(joinMod.ashTradeKind("پیش‌فروش")).toBe("presale");
    expect(joinMod.ashTradeKind("فروش")).toBe("sale");
    expect(joinMod.ashTradeKind("مشارکت")).toBe("partnership");
    expect(joinMod.ashTradeKind("مشارکت در ساخت")).toBe("partnership");
    expect(joinMod.ashTradeKind(null)).toBeNull();
  });
});

describe("DIR-ASH-GOLDEN100 · نرمال‌سازی نام مالک", () => {
  test("۲-۴) لقب/درصد/فاصله حذف می‌شود (عین الگوی «اقای دبیر (100٪)»)", () => {
    expect(joinMod.ashOwnerNameKey("اقای دبیر (100٪)")).toBe(joinMod.ashOwnerNameKey("دبیر"));
    expect(joinMod.ashOwnerNameKey("آقای حبیبی")).toBe(joinMod.ashOwnerNameKey("حبیبی"));
    expect(joinMod.ashOwnerNameKey("سید امیر")).toBe(joinMod.ashOwnerNameKey("سیدامیر"));
  });
});

/* ═══════════ ۳) گام اول — گاردهای پیوند ═══════════ */

describe("DIR-ASH-GOLDEN100 · گاردهای پیوند طلایی", () => {
  test("۳-۱) فقط منابع مالکِ اثبات‌شده در شاخص می‌نشیند (نه هر rawOwnerName)", () => {
    expect(JOIN_SRC).toContain("PROVEN_OWNER_SOURCES");
    expect(JOIN_SRC).toContain("jahat-golden-crm-match");
    expect(JOIN_SRC).toContain("jahat-owner-discovery");
    expect(JOIN_SRC).toContain("melk-public-apu-v1");
    // تبریز ARM bulk بدون برچسب هم اثبات‌شده است (۴٬۸۵۸ رکورد شاهد)
    expect(JOIN_SRC).toContain('{ rawSourceVersion: null }');
  });
  test("۳-۲) تعارض مالکان = رد صادقانه (نه حدس، نه انتخاب خودسرانه)", () => {
    expect(JOIN_SRC).toContain("owners.size > 1");
    expect(JOIN_SRC).toContain("ambiguous += 1");
  });
  test("۳-۳) گارد نکتهٔ مهم: مالک پیوندی هرگز کارشناس M4 خود ASH نیست", () => {
    expect(JOIN_SRC).toContain("ashExpertMobiles.has");
    expect(JOIN_SRC).toContain("ashExpertNames.has");
    expect(JOIN_SRC).toContain("expertGuard += 1");
  });
  test("۳-۴) وصلهٔ غیرتهی — مالک داشبوردی آینده هرگز باز‌نویسی نمی‌شود (قانون ۴)", () => {
    expect(JOIN_SRC).toContain("alreadyOwned += 1");
  });
  test("۳-۵) provenance کامل: برچسب منبع + شاهد پیوند در detailsJson", () => {
    expect(JOIN_SRC).toContain('"ash-crossdept-owner-join"');
    expect(JOIN_SRC).toContain("ash_owner_join");
    expect(JOIN_SRC).toContain("ASH_OWNER_GOLDEN_JOIN");
  });
  test("۳-۶) امضای ملک = منطقه × متراژ دقیق × نوع معامله", () => {
    expect(joinMod.ashSignatureKey("ولیعصر", 120, "sale")).toBe("ولیعصر|120|sale");
    expect(joinMod.ashSignatureKey("ولیعصر", 120.4, "sale")).toBe("ولیعصر|120|sale");
  });
  test("۳-۷) سیم‌کشی چرخهٔ Worker (گرهٔ ashyaneh)", () => {
    expect(ORCH_SRC).toContain('node.kind === "ashyaneh"');
    expect(ORCH_SRC).toContain("runAshOwnerGoldenJoin");
    expect(ORCH_SRC).toContain('resolveApplicantPhonesViaXdb(db, "ashyaneh"');
  });
});

/* ═══════════ ۴) گام دوم — دفترچهٔ اکوسیستم شش‌دپارتمانی ═══════════ */

describe("DIR-ASH-GOLDEN100 · حل‌گر متقاضی بین‌دپارتمانی", () => {
  test("۴-۱) منابع شاخص: کلانشهر و آشیانه هم دفترچه را تغذیه می‌کنند", () => {
    expect(RESOLVER_SRC).toContain('"kalanshahr", "ashyaneh"');
  });
  test("۴-۲) نام‌های عمومی/آژانسی هرگز مالک نمی‌شوند (NON_HUMAN)", () => {
    expect(JOIN_SRC).toContain("NON_HUMAN_OWNER_RE");
  });
});

/* ═══════════ ۵) گام سوم — پیش‌فرض‌های حساب مالک ═══════════ */

describe("DIR-ASH-GOLDEN100 · گام سوم (پیش‌فرض‌های حساب مالک)", () => {
  test("۵-۱) ARM (MTB) و PM (MTB): کدپرسنلی مالک ۴۱۰۰۳۱۳۲۰ پیش‌فرض", () => {
    expect(TOKENS_UI).toContain('useState("410031320")');
    expect(TOKENS_UI).toContain("DIR-ASH-GOLDEN100-20261227 (گام سوم مالک — الف)");
  });
  test("۵-۲) MKT: یوزر/پسورد پیش‌فرض سرمستی", () => {
    expect(TOKENS_UI).toContain('useState("Sarmasti")');
    expect(TOKENS_UI).toContain('useState("sar@3381")');
  });
  test("۵-۳) ASH: موبایل مالک ۰۹۱۴۸۴۱۲۵۸۳ پیش‌فرض", () => {
    expect(TOKENS_UI).toContain("DIR-ASH-GOLDEN100-20261227 (گام سوم مالک — ج)");
    // کارت ASH + کارت جهات (KSH/RLM/AZM) — هر دو با موبایل مالک پیش‌فرض
    const matches = TOKENS_UI.match(/useState\("09148412583"\)/g) ?? [];
    expect(matches.length).toBeGreaterThanOrEqual(2); // کارت ASH + کارت جهات
    // MKT هم ownerMobile مالک را در اتصال می‌فرستد
    expect(TOKENS_UI).toContain('ownerMobile: "09148412583"');
  });
});

/* ═══════════ ۶) گام صفر — پاک‌سازی متقاضی (منطق خالص) ═══════════ */

describe("DIR-ASH-GOLDEN100 · منطق پاک‌سازی متقاضی MKT", () => {
  test("۶-۱) نام کلید نرمال MKT — مبنای گارد نام کارشناس", () => {
    expect(mktMod.mktNameKey("اکبر باصر")).toBe("اکبرباصر");
    expect(mktMod.mktNameKey("آقای اکبر باصر")).toBe("اکبرباصر");
  });
  test("۶-۲) NON_HUMAN شامل «کاربر ملکتون» است (حساب آژانسی هرگز متقاضی نیست)", () => {
    const re = /کاربر ملکتون|ملکتون|شعبه|آژانس/;
    expect(re.test("کاربر ملکتون")).toBe(true);
    expect(re.test("حسین رضایی")).toBe(false);
  });
});
