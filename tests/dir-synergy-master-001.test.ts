/**
 * DIR-SYNERGY-MASTER — حکم شورا ۱۴۰۵/۰۹/۳۱ «دروازهٔ یکپارچه‌سازی هوشمند»
 * ---------------------------------------------------------------------------
 * گاردهای رگرسیون سه فاز حکم:
 *   اولاً — حروف اختصاری دپارتمان‌ها (MTB/KSH/RLM/AZM) در بینش کاشی‌ها ·
 *           فهرست‌های چهارگانه · فیلترها
 *   فاز ۱  — موتور اتصال: خزانهٔ env · چرخه حیات سشن (۴۰۱/۴۰۰ → ورود مجدد →
 *           تلاش دوباره) · کاندیدهای اندپوینت · Headless ایزوله
 *   فاز ۲  — تجربهٔ بدون اصطکاک: کارت «وضعیت همگام‌سازی دپارتمان‌ها» (فقط وضعیت)
 *           + سینک خاموش پس‌زمینه (departmentsCycle → runJahatDiscoveryAll)
 *   فاز ۳  — حذف کارت KPI «اطلاعات مالک» از M1 + ثبت داده با برچسب دپارتمان
 */

import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const TILES = "src/core/tiles/tiles";
const M1_PAGE = read(`${TILES}/arm-listing/ArmListingsPage.tsx`);
const M2_PAGE = read(`${TILES}/arm-request/ArmRequestsPage.tsx`);
const M3_PAGE = read(`${TILES}/transactions-contracts/TransactionsTab.tsx`);
const M4_PAGE = read(`${TILES}/experts/ExpertsPage.tsx`);
const ENGINE = read("src/lib/integrations/jahat/owner-discovery.ts");
const HEADLESS = read("src/lib/integrations/jahat/headless-jahat.ts");
const JOBS_SRC = read("src/core/runtime/jobs.ts");
const SETTINGS_DEPT = read(`${TILES}/settings/DepartmentsSection.tsx`);
const STATUS_ROUTE = read("src/app/api/crm/departments/sync/route.ts");

/* ═══════════════════════ اولاً — حروف اختصاری دپارتمان‌ها ═══════════════════════ */

describe("DIR-SYNERGY-MASTER · اولاً — حروف اختصاری (MTB/KSH/RLM/AZM)", () => {
  test("۱-۱) رجیستری — TENANT_FA اختصاری + TENANT_FA_FULL نام کامل + tenantFaToKey دوجهته", async () => {
    const mod = await import("@/lib/tenants");
    expect(mod.TENANT_FA.tabriz).toBe("MTB");
    expect(mod.TENANT_FA.kalanshahr).toBe("KSH");
    expect(mod.TENANT_FA.royalmelk).toBe("RLM");
    expect(mod.TENANT_FA.azarmelk).toBe("AZM");
    expect(mod.TENANT_FA_FULL.kalanshahr).toBe("کلانشهر");
    expect(mod.tenantFaToKey("KSH")).toBe("kalanshahr");
    expect(mod.tenantFaToKey("کلانشهر")).toBe("kalanshahr");
    expect(mod.tenantDbValueToFa("melk-tabriz")).toBe("MTB");
    expect(mod.tenantFullLabel("kalanshahr")).toBe("KSH"); // گام چهارم DIR-MKT-EXPAND-002: نام فارسی حذف شد
  });

  test("۱-۲) بینش کاشی‌ها (M1/M2) — زیرنویس KPI: MTB · KSH · RLM · AZM", () => {
    for (const page of [M1_PAGE, M2_PAGE]) {
      expect(page).toContain("همهٔ دپارتمان‌ها — MTB · KSH · RLM · AZM");
      expect(page).not.toContain("— ملک تبریز · کلانشهر · رویال ملک · آذرملک");
    }
  });

  test("۱-۳) فیلترهای فهرست‌های چهارگانه — راهنمای فیلتر دپارتمان اختصاری", () => {
    // DIR-M3-MTB-ONLY-001 (گام اول مالک): کاشی معاملات فقط MTB — فیلتر دپارتمان ندارد؛
    // راهنمای اختصار فقط برای فهرست‌های ادغامی M1/M2/M4 معنا دارد.
    for (const page of [M1_PAGE, M2_PAGE, M4_PAGE]) {
      expect(page).toContain("(MTB · KSH · RLM · AZM · MKT)");
      expect(page).not.toContain("(ملک تبریز · کلانشهر · رویال ملک · آذرملک)");
    }
  });

  test("۱-۴) سربرگ قاب کاشی‌ها (FourListsTileChrome) + نوار نشانگرها (compact)", () => {
    const chrome = read("src/components/tiles/FourListsTileChrome.tsx");
    expect(chrome).toContain("(MTB · KSH · RLM · AZM · MKT — ستون «دپارتمان»)");
    const conn = read("src/components/app/ConnectionIndicators.tsx");
    expect(conn).toContain('kalanshahrApi: "KSH"');
    expect(conn).toContain('royalmelkApi: "RLM"');
    expect(conn).toContain('azarmelkApi: "AZM"');
  });

  test("۱-۵) نوار بخش فوق پیشرفته — برچسب دپارتمان d.short (بینش کاشی)", () => {
    const comp = read("src/components/tiles/SuperListUpdate.tsx");
    expect(comp).toContain("{d.short}");
    expect(comp).toContain("KSH · RLM · AZM");
    expect(comp).not.toContain("— کلانشهر · رویال‌ملک · آذرملک)");
  });

  test("۱-۶) نمای API وضعیت دپارتمان — فیلد short در four-lists + sync", () => {
    const fl = read("src/lib/melk-api/four-lists.ts");
    expect(fl).toContain("short: string;");
    expect(fl).toContain("short: v.short");
    const syncSrc = read("src/lib/integrations/jahat/sync.ts");
    expect(syncSrc).toContain("short: TENANT_FA[dept.key]");
  });
});

/* ═══════════════════════ فاز ۱ — موتور اتصال (API Client Engine) ═══════════════════════ */

describe("DIR-SYNERGY-MASTER · فاز ۱ — خزانهٔ اعتبارنامه + پارسرهای دفاعی", () => {
  const saved: Record<string, string | undefined> = {};

  beforeAll(() => {
    for (const k of ["MELK_DEPT_KSH_PHONE", "MELK_DEPT_KSH_PASSWORD", "MELK_DEPT_KSH_TOKEN", "MELK_DEPT_AZM_TOKEN"]) {
      saved[k] = process.env[k];
      delete process.env[k];
    }
  });
  afterAll(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  test("۲-۱) خزانهٔ env — خواندن/نبودِ اعتبارنامه (صفر fallback)", async () => {
    const mod = await import("@/lib/integrations/jahat/owner-discovery");
    expect(mod.hasDeptCredentials("kalanshahr")).toBe(false);
    process.env.MELK_DEPT_KSH_TOKEN = "test-token-1";
    expect(mod.hasDeptCredentials("kalanshahr")).toBe(true);
    expect(mod.readDeptCredentials("kalanshahr").token).toBe("test-token-1");
    delete process.env.MELK_DEPT_KSH_TOKEN;
    process.env.MELK_DEPT_KSH_PHONE = "09141112233";
    process.env.MELK_DEPT_KSH_PASSWORD = "secret-1";
    expect(mod.hasDeptCredentials("kalanshahr")).toBe(true);
    delete process.env.MELK_DEPT_KSH_PHONE;
    delete process.env.MELK_DEPT_KSH_PASSWORD;
  });

  test("۲-۲) نرمال‌سازی موبایل ایران (ارقام فارسی/عربی + +98)", async () => {
    const { normalizeIranMobile } = await import("@/lib/integrations/jahat/owner-discovery");
    expect(normalizeIranMobile("09141112233")).toBe("09141112233");
    expect(normalizeIranMobile("+989144445566")).toBe("09144445566");
    expect(normalizeIranMobile("۰۹۱۲۳۴۵۶۷۸۹")).toBe("09123456789");
    expect(normalizeIranMobile(9141112233)).toBe("09141112233"); // عدد بدون صفر ابتدا
    expect(normalizeIranMobile("0912")).toBeNull();
    expect(normalizeIranMobile(null)).toBeNull();
  });

  test("۲-۳) تجزیهٔ دفاعی رجیستری مالک (parseOwnerRegistryRows)", async () => {
    const { parseOwnerRegistryRows } = await import("@/lib/integrations/jahat/owner-discovery");
    const rows = [
      { estateCode: 1805, owner: { firstName: "علیرضا", lastName: "آقائی", phoneNumber: "09144367127" } },
      { estateCode: 494, ownerName: "ملک تست", ownerMobile: "+989141112233" },
      { estateCode: 999, title: "بدون مالک" },
    ];
    const owners = parseOwnerRegistryRows(rows as never);
    expect(owners).toHaveLength(2);
    expect(owners[0]).toMatchObject({ estateCode: "1805", ownerName: "علیرضا آقائی", ownerMobile: "09144367127" });
    expect(owners[1]).toMatchObject({ estateCode: "494", ownerName: "ملک تست", ownerMobile: "09141112233" });
  });

  test("۲-۴) نگاشت ردیف درخواست کشف‌شده → برچسب دپارتمان (پیشوند + tenantId + source)", async () => {
    const { mapDiscoveredRequestRow } = await import("@/lib/integrations/jahat/owner-discovery");
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const row = mapDiscoveredRequestRow(JAHAT_DEPARTMENTS.kalanshahr, {
      requestCode: 901, customerName: "متقاضی کشف‌شده", customerMobile: "09122223344",
      updatedAt: "2026-12-13T10:00:00.000Z",
    } as never);
    expect(row).not.toBeNull();
    expect(row!.requestCode).toBe("KSH-901");
    expect(row!.source).toBe("kalanshahr");
    expect(row!.tenantId).toBe("kalanshahr");
    expect(row!.customerName).toBe("متقاضی کشف‌شده");
    expect(row!.customerMobile).toBe("09122223344");
    expect(row!.armUpdatedAt?.toISOString()).toBe("2026-12-13T10:00:00.000Z");
  });

  test("۲-۵) ساختار موتور — هدرهای استاندارد + Refresh Token + مسیر ورود Swagger", () => {
    // فاز ۱/۱ — ورود خودکار + توکن تازه + یک تلاش مجدد
    expect(ENGINE).toContain("clearJahatSession(dept.key)");
    expect(ENGINE).toContain("return await attempt()");
    // فاز ۱/۲ — استانداردهای HTTP (Bearer/X-Site-Token/Cookie/authorization)
    expect(ENGINE).toContain("h.Authorization = `Bearer ${session.accessToken}`");
    expect(ENGINE).toContain('h["X-Site-Token"] = session.accessToken');
    expect(ENGINE).toContain("h.Cookie = session.cookie");
    expect(ENGINE).toContain("h.authorization = session.accessToken");
    // مسیر ورود عین حکم: /api/v1/user/login
    expect(ENGINE).toContain('v2: "/api/v1/user/login"');
    // ۴۰۱/۴۰۰ → ورود مجدد (فراخوانی حکم)
    expect(ENGINE).toContain("err.status === 401 || err.status === 400");
  });

  test("۲-۶) Headless ایزوله — playwright با import تنبل + حالات صادقانه (DIR-MASTER-TOUCH: موتور عمومی headless-jahat)", () => {
    expect(HEADLESS).toContain('await import("playwright")');
    expect(HEADLESS).toContain('"headless_unavailable"');
    expect(HEADLESS).toContain('"auth_failed"');
    expect(HEADLESS).toContain('"response"'); // Network Interception (DIR-MASTER-TOUCH)
  });

  test("۲-۶-ب) Headless رفتاری — با chromium سرکش خطا → auth_failed صادقانه (قانون ۱۶)", async () => {
    const { azarmelkHeadlessLoginWith } = await import("@/lib/integrations/jahat/headless-azarmelk");
    const res = await azarmelkHeadlessLoginWith(
      { launch: async () => { throw new Error("browser binary missing"); } } as never,
      "09141112233",
      "secret",
    );
    expect(res.ok).toBe(false);
    expect((res as { state: string }).state).toBe("auth_failed");
    expect((res as { detail: string }).detail).toContain("browser binary missing");
  });
});

/* ═══════════════════════ فاز ۱/۳ + فاز ۳/۳ — اجرای کامل (Refresh + ثبت داده با برچسب) ═══════════════════════ */

describe("DIR-SYNERGY-MASTER · اجرای کشف — ۴۰۱→ورود مجدد→تلاش دیگر + ثبت داده", () => {
  const savedEnv: Record<string, string | undefined> = {};
  const origFetch = globalThis.fetch;
  let authedCalls = 0;
  let db: import("@prisma/client").PrismaClient;

  beforeAll(async () => {
    for (const k of ["MELK_DEPT_KSH_TOKEN", "MELK_DEPT_KSH_PHONE", "MELK_DEPT_KSH_PASSWORD"]) {
      savedEnv[k] = process.env[k];
      delete process.env[k];
    }
    const { PrismaClient } = await import("@prisma/client");
    db = new PrismaClient();
    // پاک‌سازی رکوردهای احتمالی اجرای قبلی همین تست
    await db.propertyRecord.deleteMany({ where: { propertyCode: "KSH-1805" } });
    await db.requestRecord.deleteMany({ where: { requestCode: "KSH-901" } });
    await db.syncJobState.deleteMany({ where: { jobId: "dept-disc-kalanshahr" } });
  });

  afterAll(async () => {
    globalThis.fetch = origFetch;
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    const { clearJahatSession } = await import("@/lib/integrations/jahat/owner-discovery");
    clearJahatSession("kalanshahr");
    // پاک‌سازی رکوردهای کشف همین تست (قانون ۲۰ — تست DB را آلوده نمی‌گذارد)
    await db.propertyRecord.deleteMany({ where: { propertyCode: "KSH-1805" } });
    await db.requestRecord.deleteMany({ where: { requestCode: "KSH-901" } });
    await db.syncJobState.deleteMany({ where: { jobId: "dept-disc-kalanshahr" } });
    await db.$disconnect?.();
  });

  test("۳-۱) صداقت (قانون ۱۶): بی‌اعتبارنامه = auth_required — هیچ عددی جعل نمی‌شود", async () => {
    const { runJahatOwnerDiscovery, clearJahatSession } = await import("@/lib/integrations/jahat/owner-discovery");
    clearJahatSession("kalanshahr");
    const stage = await runJahatOwnerDiscovery(db, "kalanshahr", { source: "manual" });
    expect(stage.ran).toBe(true);
    expect(stage.state).toBe("auth_required");
    expect(stage.ownerPatched).toBe(0);
    expect(stage.requestWritten).toBe(0);
  });

  test("۳-۲) چرخه حیات سشن: ۴۰۱ → ورود مجدد خودکار از خزانه → تلاش دیگر → ثبت داده با برچسب دپارتمان", async () => {
    process.env.MELK_DEPT_KSH_TOKEN = "ksh-vault-token-1";
    const { runJahatOwnerDiscovery, clearJahatSession } = await import("@/lib/integrations/jahat/owner-discovery");
    clearJahatSession("kalanshahr");

    // بذر: آگهی KSH-1805 دپارتمان کلانشهر (فاقد اطلاعات مالک)
    await db.propertyRecord.create({
      data: {
        id: "dir-synergy-1805", propertyCode: "KSH-1805", tenantId: "kalanshahr",
        title: "آگهی کشف", status: null, ownerName: null,
      },
    });

    authedCalls = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const path = new URL(url).pathname;
      // نخستین فراخوانی احرازشده = ۴۰۱ (توکن کهنه) → Refresh Token منطق فعال می‌شود
      if (path.startsWith("/api/v1/account/estate/list")) {
        authedCalls += 1;
        if (authedCalls === 1) return new Response(JSON.stringify({ message: "توکن منقضی شده است" }), { status: 401 });
        return new Response(JSON.stringify({ data: [{ estateCode: 1805, ownerName: "مالک کشف‌شده", ownerMobile: "09141112233" }] }), { status: 200 });
      }
      if (path.startsWith("/api/v1/account/request/list")) {
        return new Response(JSON.stringify({ data: [{ requestCode: 901, customerName: "متقاضی کشف‌شده", customerMobile: "09122223344" }] }), { status: 200 });
      }
      return new Response(JSON.stringify({ message: "Cannot GET" }), { status: 404 });
    }) as unknown as typeof fetch;

    const stage = await runJahatOwnerDiscovery(db, "kalanshahr", { source: "manual" });
    // Refresh: نخستین ۴۰۱ + ورود مجدد + همان مسیر دوباره ۲۰۰ → تلاش مجدد کار کرد
    expect(authedCalls).toBeGreaterThanOrEqual(2);
    expect(stage.state).toBe("ok");
    expect(stage.ownerPatched).toBe(1);
    expect(stage.requestWritten).toBe(1);
    expect(stage.endpoint).toContain("/api/v1/account/estate/list");

    // ثبت اطلاعات مالک (M1) با برچسب دپارتمان — وصلهٔ غیرتهی
    const prop = await db.propertyRecord.findUnique({ where: { propertyCode: "KSH-1805" } });
    expect(prop?.rawOwnerName).toBe("مالک کشف‌شده");
    expect(prop?.rawOwnerMobile).toBe("09141112233");
    expect(prop?.rawSourceVersion).toBe("jahat-owner-discovery");
    expect(prop?.extractionBatchId).toMatch(/^disc-kalanshahr-/);

    // ثبت اطلاعات متقاضی (M2) با برچسب دپارتمان (tenantId + source)
    const req = await db.requestRecord.findUnique({ where: { requestCode: "KSH-901" } });
    expect(req?.tenantId).toBe("kalanshahr");
    expect(req?.source).toBe("kalanshahr");
    expect(req?.customerName).toBe("متقاضی کشف‌شده");
    expect(req?.customerMobile).toBe("09122223344");

    // وضعیت SyncJobState «dept-disc-kalanshahr» ثبت شد (فاز ۲ داشبورد)
    const job = await db.syncJobState.findUnique({ where: { jobId: "dept-disc-kalanshahr" } });
    expect(job?.status).toBe("done");
    expect(job?.detailJson).toContain('"state":"ok"');
  });

  test("۳-۳) نمای وضعیت کشف (readJahatDiscoveryStatus) — شمارش مالک/متقاضی ثبت‌شده", async () => {
    const { readJahatDiscoveryStatus } = await import("@/lib/integrations/jahat/owner-discovery");
    const views = await readJahatDiscoveryStatus(db);
    const ksh = views.find((v) => v.key === "kalanshahr");
    expect(ksh).toBeDefined();
    expect(ksh!.state).toBe("ok");
    expect(ksh!.hasCredentials).toBe(true);
    expect(ksh!.ownerComplete).toBeGreaterThanOrEqual(1);
    expect(ksh!.customerComplete).toBeGreaterThanOrEqual(1);
  });
});

/* ═══════════════════════ فاز ۲ — تجربهٔ بدون اصطکاک + سینک خاموش ═══════════════════════ */

describe("DIR-SYNERGY-MASTER · فاز ۲ — Frictionless UI + سینک خاموش پس‌زمینه", () => {
  test("۴-۱) کارت «وضعیت همگام‌سازی دپارتمان‌ها» — صرفاً وضعیت؛ صفر فرم احراز", () => {
    expect(SETTINGS_DEPT).toContain("وضعیت همگام‌سازی دپارتمان‌ها");
    expect(SETTINGS_DEPT).not.toContain("<Input");
    expect(SETTINGS_DEPT).not.toContain('type="password"');
    expect(SETTINGS_DEPT).toContain("در حال اتصال...");
    expect(SETTINGS_DEPT).toContain("همگام‌سازی موفق");
    expect(SETTINGS_DEPT).toContain("دریافت");
    expect(SETTINGS_DEPT).toContain("در انتظار اعتبارنامهٔ خزانه"); // صداقت قانون ۱۶
    expect(SETTINGS_DEPT).toContain("d.short");
  });

  test("۴-۲) سینک خاموش پس‌زمینه — چرخه Worker اجرای discovery را دنبال سینک عمومی می‌آورد (DIR-ECOSYSTEM-FINAL: رجیستری‌محور)", () => {
    // حلقهٔ دینامیک رجیستری (orchestrator.ts — findMany isActive) جایگزین حلقهٔ هاردکد شد
    expect(JOBS_SRC).toContain("runDepartmentsDiscoveryCycle");
    expect(JOBS_SRC).toContain('await import("@/lib/integrations/jahat/orchestrator")');
    expect(JOBS_SRC).toContain('{ source: "cycle" }');
  });

  test("۴-۳) روت وضعیت — discovery در پاسخ GET (منبع کارت داشبورد)", () => {
    expect(STATUS_ROUTE).toContain("readJahatDiscoveryStatus");
    expect(STATUS_ROUTE).toContain("departments, discovery");
  });
});

/* ═══════════════════════ فاز ۳ — UI کاشی M1 + ستون کارشناس M2 ═══════════════════════ */

describe("DIR-SYNERGY-MASTER · فاز ۳ + DIR-MASTER-TOUCH/ثانیاً — احیای کارت KPI «اطلاعات مالک» + موبایل کارشناس M2", () => {
  test("۵-۱) M1 — کارت «اطلاعات مالک» احیا شد (DIR-MASTER-TOUCH/ثانیاً — گرید پنج‌تایی)", () => {
    expect(M1_PAGE).toContain('label={"اطلاعات مالک"}');
    expect(M1_PAGE).toContain("deptOwnerInfoBreakdown");
    expect(M1_PAGE).toContain("ownerInfoPct");
    expect(M1_PAGE).toContain("icon={Phone}");
    expect(M1_PAGE).toContain('xl:grid-cols-5');
  });

  test("۵-۲) M2 — موبایل کارشناس دقیقاً زیر نام او (DIR-EXPERT-PHONE-001 پابرجا)", () => {
    expect(M2_PAGE).toContain("actorMobile");
    expect(M2_PAGE).toContain("تماس با کارشناس");
    expect(M2_PAGE).toContain("tel:");
    expect(M2_PAGE).toContain("r.actorMobile");
    expect(M2_PAGE).toContain("موبایل ثبت‌نشده");
  });
});
