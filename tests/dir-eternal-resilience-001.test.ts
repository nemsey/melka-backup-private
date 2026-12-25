/**
 * DIR-ETERNAL-RESILIENCE-PROTOCOL — گارد رگرسیون حکم شورا
 * ---------------------------------------------------------------------------
 * اولاً — ریشه‌یابی و رفع اختلاف آمار کارشناسان (۲۶۱ / ۲۳۵ / ۳۲۲) + بازبینی
 *   فراکامل آمار بینش‌های کاشی‌ها (منبع یگانهٔ «پرسنل ثبت‌شده» = ExpertProfile؛
 *   ارزش‌های مشتق KPI از شمارش سمت سرور، نه ردیف‌های صفحه)؛
 * ثانیاً — آمار بینش‌های کاشی کارشناسان به تفکیک چهار دپارتمان (چیپ‌ها)؛
 * ثالثاً — سه فاز پروتکل تداوم و دسترس‌پذیری بالا:
 *   فاز ۱) تحلیل هدرهای احراز و ذخیرهٔ «کلیدهای دسترسی پایدار» در خزانهٔ سشن؛
 *   فاز ۲) چرخهٔ خودکار تمدید نشست (Scheduler درون Worker · پیش‌فرض هر ۴ ساعت)؛
 *   فاز ۳) آینهٔ دادهٔ محلی + Fallback هوشمند لایهٔ داده (قطعی مبدأ = سروشده از آینه).
 * صداقت (قانون ۱۶): هر عددی از منبع واقعی؛ هیچ سشن/عدد جعلی نه.
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const SYNC_STATUS = read("src/lib/integrations/jahat/sync.ts");
const M1_PAGE = read("src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx");
const M2_PAGE = read("src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx");
const M4_PAGE = read("src/core/tiles/tiles/experts/ExpertsPage.tsx");
const EXPERTS_ROUTE = read("src/app/api/experts/route.ts");
const PROFILE_STORE = read("src/lib/experts/profile-store.ts");
const HEADLESS = read("src/lib/integrations/jahat/headless-jahat.ts");
const SESSION_VAULT = read("src/lib/integrations/jahat/session-vault.ts");
const SESSION_RENEWAL = read("src/lib/integrations/jahat/session-renewal.ts");
const MIRROR_FALLBACK = read("src/lib/integrations/jahat/mirror-fallback.ts");
const JOBS = read("src/core/runtime/jobs.ts");
const CATALOG_DAEMON = read("src/lib/melk-api/catalog-daemon.ts");

/** DB تست — ایزوله از تولید (پیش‌فرض جدول‌ها موجود: DepartmentRegistry چهار ردیف) */
const TEST_DB_URL = "file:/home/z/my-project/db/test.db";

/* ═══════════════════ اولاً — ریشه‌یابی اختلاف آمار کارشناسان ═══════════════════ */

describe("DIR-ETERNAL-RESILIENCE · اولاً — یک منبع حقیقت برای «پرسنل ثبت‌شده»", () => {
  test("۱-۱) ریشهٔ اختلاف ۳۲۲/۲۳۵ حذف شد — ردیف MTB از ExpertProfile می‌خواند، نه جدول موازی ExpertRecord", () => {
    // منبع یگانه: شمار «کارشناس» گرهٔ ملک تبریز = ExpertProfile (رجیستری M4)
    expect(SYNC_STATUS).toContain("db.expertProfile.count({ where: { tenantId: TENANT_DB_VALUES.tabriz } })");
    // جدول موازی کهنه (ExpertRecord · آینهٔ ARM) دیگر منبع آمار «کارشناس» نیست
    expect(SYNC_STATUS).not.toContain("db.expertRecord.count()");
    // برچسب ریشه‌یابی برای نسل‌های بعد
    expect(SYNC_STATUS).toContain("DIR-ETERNAL-RESILIENCE-PROTOCOL (اولاً — ریشه‌یابی اختلاف آمار کارشناسان)");
  });

  test("۱-۲) رفتاری — جمع چهار ردیف دپارتمان = کل رجیستری؛ ردیف ExpertRecord عدد را تغییر نمی‌دهد", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { readJahatDepartmentsStatus } = await import("@/lib/integrations/jahat/sync");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    const stamp = Date.now();
    try {
      // پاک‌سازی هر ردیف کهنهٔ همین گارد (قانون ۲۰ — idempotent)
      await db.expertProfile.deleteMany({ where: { id: { contains: `eternal-${stamp}` } } });
      await db.expertRecord.deleteMany({ where: { id: { contains: `eternal-${stamp}` } } });

      const before = await db.expertProfile.count({ where: { tenantId: "melk-tabriz" } });
      // چهار ردیف نمونهٔ «پرسنل ثبت‌شده» در چهار دپارتمان
      await db.expertProfile.createMany({
        data: [
          { id: `eternal-${stamp}-mtb`, tenantId: "melk-tabriz", fullName: "پرسنل تست MTB", active: true },
          { id: `eternal-${stamp}-ksh`, tenantId: "kalanshahr", fullName: "پرسنل تست KSH", active: true },
          { id: `eternal-${stamp}-rlm`, tenantId: "royalmelk", fullName: "پرسنل تست RLM", active: true },
          { id: `eternal-${stamp}-azm`, tenantId: "azarmelk", fullName: "پرسنل تست AZM", active: true },
        ],
      });
      // ردیف جدول موازی کهنه (ExpertRecord) — نباید در آمار «کارشناس» شمرده شود
      await db.expertRecord.create({
        data: { id: `eternal-${stamp}-arm`, personnelCode: `eternal-${stamp}-arm`, fullName: "آینهٔ کهنهٔ ARM", mobile: "09140000000", role: "کارشناس", businessTitle: "شعبهٔ آزمون", createdAt: new Date(), tenantId: "melk-tabriz", active: true },
      });

      const views = await readJahatDepartmentsStatus(db);
      const tabriz = views.find((v) => v.key === "tabriz");
      expect(tabriz).toBeTruthy();
      expect(tabriz!.rows.experts).toBe(before + 1); // فقط پرسنل رجیستری — نه آینهٔ کهنه

      // جمع چهار ردیف = کل رجیستری ExpertProfile (هم‌ارز کارت «کل کارشناسان و کارکنان» M4)
      const totalProfiles = await db.expertProfile.count();
      const sumRows = views.reduce((acc, v) => acc + v.rows.experts, 0);
      expect(sumRows).toBe(totalProfiles);
    } finally {
      await db.expertProfile.deleteMany({ where: { id: { contains: `eternal-${stamp}` } } });
      await db.expertRecord.deleteMany({ where: { id: { contains: `eternal-${stamp}` } } });
      await db.$disconnect?.();
    }
  });

  test("۱-۳) M1 — «کارشناسان فعال» و «آگهی امروز» از شمارش سمت سرور روی کل کاتالوگ (پایدار — هم‌ارز چیپ‌ها)", () => {
    // ارزش اصلی = جمع سطرهای سرور روی دامنهٔ جاری (نه Set ردیف‌های صفحه)
    expect(M1_PAGE).toContain("const activeRealtorsServer = ownerAddrScope.reduce((acc, s) => acc + s.activeRealtors, 0);");
    expect(M1_PAGE).toContain("const todayCountServer = ownerAddrScope.reduce((acc, s) => acc + s.todayCount, 0);");
    expect(M1_PAGE).toContain("deptStats.length > 0 ? activeRealtorsServer :");
    expect(M1_PAGE).toContain("deptStats.length > 0 ? todayCountServer :");
    // زیرنویس کارت، مفهوم را صریح می‌کند (تفکیک از «پرسنل ثبت‌شده»)
    expect(M1_PAGE).toContain("کارشناس دارای آگهی ثبت‌شده در دامنهٔ جاری — تفکیک دپارتمانی در چیپ‌ها");
  });

  test("۱-۴) M2 — «کارشناسان ثبت‌کننده» و «درخواست امروز» از همان منبع سمت سرور (عین الگوی M1)", () => {
    expect(M2_PAGE).toContain("const todayCountServer = deptScopeRows.reduce((acc, s) => acc + s.todayCount, 0);");
    expect(M2_PAGE).toContain("const activeRealtorsServer = deptScopeRows.reduce((acc, s) => acc + s.activeActors, 0);");
    expect(M2_PAGE).toContain("deptStats.length > 0 ? todayCountServer :");
    expect(M2_PAGE).toContain("deptStats.length > 0 ? activeRealtorsServer :");
    expect(M2_PAGE).toContain("کارشناس ثبت‌کنندهٔ درخواست در دامنهٔ جاری — تفکیک دپارتمانی در چیپ‌ها");
  });
});

/* ═══════════════════ ثانیاً — آمار بینش‌های کاشی کارشناسان به تفکیک دپارتمان ═══════════════════ */

describe("DIR-ETERNAL-RESILIENCE · ثانیاً — کاشی M4 با تفکیک چهار دپارتمان", () => {
  test("۲-۱) API — /api/experts آمار تفکیکی دپارتمان‌ها را می‌دهد (departmentStats)", () => {
    expect(EXPERTS_ROUTE).toContain("expertDepartmentStats");
    expect(EXPERTS_ROUTE).toContain("departmentStats,");
  });

  test("۲-۲) موتور آمار — expertDepartmentStats: total/withBranch/sale/rent هر دپارتمان", () => {
    expect(PROFILE_STORE).toContain("export async function expertDepartmentStats");
    expect(PROFILE_STORE).toContain("export interface ExpertDepartmentStat");
  });

  test("۲-۳) رفتاری — چهار سطر دپارتمان با شمارش صادقانهٔ میدانی", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { expertDepartmentStats } = await import("@/lib/experts/profile-store");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    const stamp = Date.now();
    try {
      await db.expertProfile.deleteMany({ where: { id: { contains: `eternal-${stamp}` } } });
      await db.expertProfile.createMany({
        data: [
          // MTB: دو پرسنل — یکی با شعبه + مبایعه ۳ + اجاره ۲
          { id: `eternal-${stamp}-1`, tenantId: "melk-tabriz", fullName: "آزمون یک", branchTitle: "شعبه مرکزی", saleCount: 3, rentCount: 2, active: true },
          { id: `eternal-${stamp}-2`, tenantId: "melk-tabriz", fullName: "آزمون دو", saleCount: 1, rentCount: 0, active: true },
          // AZM: یک پرسنل بدون شعبه
          { id: `eternal-${stamp}-3`, tenantId: "azarmelk", fullName: "آزمون سه", saleCount: 4, rentCount: 5, active: true },
        ],
      });
      const stats = await expertDepartmentStats(db);
      const mtb = stats.find((s) => s.tenantId === "melk-tabriz");
      const azm = stats.find((s) => s.tenantId === "azarmelk");
      expect(mtb).toBeTruthy();
      expect(azm).toBeTruthy();
      expect(mtb!.withBranch).toBe(1); // فقط «آزمون یک» شعبه دارد
      // گام دوم (DIR-COUNCIL-VERIFY-2026-12-25 — حذف فراکامل مبایعه/اجاره از M4):
      // saleTotal/rentTotal از ExpertDepartmentStat حذف شدند (شاخص‌های مربوطه از کاشی M4 برداشته شدند)
      expect(azm!.withBranch).toBe(0);
    } finally {
      await db.expertProfile.deleteMany({ where: { id: { contains: `eternal-${stamp}` } } });
      await db.$disconnect?.();
    }
  });

  test("۲-۴) UI — کارت‌های KPI کاشی M4 چیپ‌های تفکیکی دپارتمان دارند", () => {
    expect(M4_PAGE).toContain("deptTotalBreakdown");
    expect(M4_PAGE).toContain("deptBranchBreakdown");
    expect(M4_PAGE).toContain("پرسنل ثبت‌شده — تفکیک دپارتمانی در چیپ‌ها");
    // ارزش کارت نیز وقتی stats حاضر است از سرور می‌آید (عین الگوی M1/M2)
    expect(M4_PAGE).toContain("deptStats.length > 0 ? withBranchServer : withBranchPage");
    // گام دوم (DIR-COUNCIL-VERIFY-2026-12-25 — حذف فراکامل مبایعه/اجاره از M4):
    // الگوهای رندر واقعی ستون/فیلتر/شاخص مبایعه/اجاره از کاشی حذف شدند
    expect(M4_PAGE).not.toContain('label="مجموع مبایعه‌نامه"');
    expect(M4_PAGE).not.toContain('label="مجموع اجاره‌نامه"');
    expect(M4_PAGE).not.toContain("<Label>مبایعه‌نامه</Label>");
    expect(M4_PAGE).not.toContain("<Label>اجاره‌نامه</Label>");
    expect(M4_PAGE).not.toContain(">مبایعه نامه</TableHead>");
    expect(M4_PAGE).not.toContain(">اجاره نامه</TableHead>");
    expect(M4_PAGE).not.toContain("r.saleCount");
    expect(M4_PAGE).not.toContain("r.rentCount");
  });
});

/* ═══════════════════ ثالثاً-فاز ۱ — کلیدهای دسترسی پایدار ═══════════════════ */

describe("DIR-ETERNAL-RESILIENCE · فاز ۱ — تحلیل هدرها و کلیدهای پایدار در خزانه", () => {
  test("۳-۱) موتور مرورگی — تحلیل هدرهای درخواست + شکار کلیدهای پایدار", () => {
    expect(HEADLESS).toContain("function harvestRequestHeaders");
    expect(HEADLESS).toContain("export interface PersistentAccessKey");
    // شنود request علاوه بر response — پیش از هر ناوبری
    expect(HEADLESS).toContain('"request", (req: RequestLike) => harvestRequestHeaders(req, watch)');
    // نتیجه‌ها کلیدها را برمی‌گردانند و همراه سشن تازه به خزانه می‌برند
    expect(HEADLESS).toContain("persistentKeys: PersistentAccessKey[]");
    expect(HEADLESS).toContain("persistentKeys: [...persistentKeys, ...(material.persistentKeys ?? [])]");
  });

  test("۳-۲) خزانه سشن مادر — قالب v2 با persistentKeys + ادغام میراث کلیدها", () => {
    expect(SESSION_VAULT).toContain("interface VaultPayloadV2");
    expect(SESSION_VAULT).toContain("function mergePersistentKeys");
    expect(SESSION_VAULT).toContain("persistentKeys: mergePersistentKeys(prevKeys, material.persistentKeys)");
    // خواندن هر دو قالب (v1 بدون کلید — سازگاری عقبه)
    expect(SESSION_VAULT).toContain("payload.v !== 1 && payload.v !== 2");
  });

  test("۳-۳) رفتاری — شکار کلید x-api-key از هدر درخواست → خزانه → بازخوانی", async () => {
    const { jahatHeadlessWithMotherSessionWith, jahatHeadlessTarget } = await import("@/lib/integrations/jahat/headless-jahat");
    const { storeMotherSession, readMotherSession, clearMotherSession } = await import("@/lib/integrations/jahat/session-vault");
    const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
    const { PrismaClient } = await import("@prisma/client");
    const dept = getJahatDepartment("kalanshahr")!;
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    await clearMotherSession(db, "kalanshahr").catch(() => undefined);
    try {
      // JWT کوتاه‌عمر واقعی (exp یک ساعت بعد) — «کلید پایدار» نیست و شکار نمی‌شود
      const shortJwt = [
        Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"),
        Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url"),
        "sig",
      ].join(".");
      // مرورگر مهربان (mock): پنل با پاسخ شبکه + «درخواست» حامل x-api-key
      const requestHandlers: Array<(req: { url: () => string; headers: () => Record<string, string> }) => void> = [];
      const responseHandlers: Array<(res: { url: () => string; json: () => Promise<unknown> }) => void> = [];
      const page = {
        on: (ev: string, fn: never) => {
          if (ev === "response") responseHandlers.push(fn as never);
          if (ev === "request") requestHandlers.push(fn as never);
        },
        goto: async () => {
          for (const h of responseHandlers) h({ url: () => "https://api.kalanshahr.com/api/v1/account/request/list?page=1", json: () => Promise.resolve({ data: [{ code: "R1" }] }) });
          for (const h of requestHandlers) h({ url: () => "https://api.kalanshahr.com/api/v1/account/request/list?page=1", headers: () => ({ "X-Api-Key": "kalanshahr-persistent-key-42", Authorization: `Bearer ${shortJwt}` }) });
          return undefined;
        },
        waitForLoadState: async () => undefined,
        evaluate: async (_fn: unknown, arg?: unknown) => {
          const entries = arg as [string, string][] | undefined;
          if (Array.isArray(entries)) return "fresh-token";
          return JSON.stringify({ accessToken: "fresh-token" });
        },
        url: () => "https://kalanshahr.com/user-panel/requests",
      };
      const context = {
        newPage: async () => page,
        cookies: async () => [{ name: "sess", value: "c1", domain: ".kalanshahr.com", path: "/", expires: -1, httpOnly: true, secure: true }],
        addCookies: async () => undefined,
        addInitScript: async () => undefined,
      };
      const chromium = { launch: async () => ({ newContext: async () => context, close: async () => undefined }) };

      const material = {
        cookies: [{ name: "sess", value: "c0", domain: ".kalanshahr.com", path: "/", expires: -1, httpOnly: true, secure: true }],
        localStorage: { accessToken: "old-token" },
        token: "old-token",
        obtainedAt: Date.now(),
        expiresAt: Date.now() + 30 * 60_000,
        via: "owner-bootstrap" as const,
      };
      const browse = await jahatHeadlessWithMotherSessionWith(jahatHeadlessTarget(dept), material, chromium as never);
      expect(browse.ok).toBe(true);
      if (!browse.ok) return;
      // کلید پایدار شکار شد و JWT کوتاه‌مدت شکار نشد (exp کوتاه/ناخوانا)
      expect(browse.persistentKeys.length).toBe(1);
      expect(browse.persistentKeys[0].name).toBe("x-api-key");
      expect(browse.persistentKeys[0].value).toBe("kalanshahr-persistent-key-42");
      // سشن تازه همراه کلیدها به خزانه برمی‌گردد
      await storeMotherSession(db, "kalanshahr", browse.refreshed);
      const back = await readMotherSession(db, "kalanshahr");
      expect(back?.persistentKeys?.length).toBe(1);
      expect(back?.persistentKeys?.[0].value).toBe("kalanshahr-persistent-key-42");
      // ذخیرهٔ سشن بعدی «بدون کلید» → میراث کلید پاک نمی‌شود (ادغام)
      await storeMotherSession(db, "kalanshahr", { ...browse.refreshed, persistentKeys: undefined });
      const back2 = await readMotherSession(db, "kalanshahr");
      expect(back2?.persistentKeys?.length).toBe(1);
    } finally {
      await clearMotherSession(db, "kalanshahr").catch(() => undefined);
      await db.$disconnect?.();
    }
  });
});

/* ═══════════════════ ثالثاً-فاز ۲ — چرخهٔ خودکار تمدید نشست ═══════════════════ */

describe("DIR-ETERNAL-RESILIENCE · فاز ۲ — چرخهٔ خودکار تمدید نشست (Scheduler درون Worker)", () => {
  test("۴-۱) Worker — کار زمان‌بندی تمدید ثبت شد (پیش‌فرض ۴ ساعت · خاموشی با env)", () => {
    expect(JOBS).toContain('sessionRenewalCycle: "session-renewal-cycle"');
    expect(JOBS).toContain("MELK_SESSION_RENEWAL_INTERVAL_MINUTES");
    expect(JOBS).toContain('envInt("MELK_SESSION_RENEWAL_INTERVAL_MINUTES", 240, 30)');
    expect(JOBS).toContain("MELK_SESSION_RENEWAL");
  });

  test("۴-۲) ماژول تمدید — رجیستری‌محور: Refresh Endpoint مبدأ برای MTB + تزریق سشن برای جهات‌ها", () => {
    expect(SESSION_RENEWAL).toContain("export async function runSessionRenewalCycle");
    expect(SESSION_RENEWAL).toContain("refreshArmTokenFromVault");
    expect(SESSION_RENEWAL).toContain("jahatHeadlessWithMotherSession");
    expect(SESSION_RENEWAL).toContain('export const SESSION_RENEWAL_JOB_ID = "session-renewal"');
    // صادقانه: بدون سشن/اعتبارنامه = auth_required؛ هیچ تمدید جعلی نه
    expect(SESSION_RENEWAL).toContain('state: "auth_required"');
  });

  test("۴-۳) رفتاری — چرخهٔ تمدید روی رجیستری (۴ گره) با صداقت کامل و ثبت وضعیت", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { runSessionRenewalCycle, SESSION_RENEWAL_JOB_ID } = await import("@/lib/integrations/jahat/session-renewal");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    try {
      const out = await runSessionRenewalCycle(db);
      expect(out.ran).toBe(true);
      // هر چهار گرهٔ رجیستری (MTB · KSH · RLM · AZM) تمدید را گرفتند — رجیستری‌محور
      expect(out.stages.length).toBeGreaterThanOrEqual(4);
      const departments = out.stages.map((s) => s.department);
      expect(departments).toContain("tabriz");
      expect(departments).toContain("kalanshahr");
      expect(departments).toContain("royalmelk");
      expect(departments).toContain("azarmelk");
      // DB تست: بدون سشن/زنجیرهٔ تمدید → هر گره صادقانه auth_required (قانون ۱۶)
      for (const s of out.stages) expect(["auth_required", "skipped", "preserved", "renewed"]).toContain(s.state);
      // حقیقت وضعیت در SyncJobState ثبت شد (خاموش — بدون UI)
      const job = await db.syncJobState.findUnique({ where: { jobId: SESSION_RENEWAL_JOB_ID } });
      expect(job).toBeTruthy();
      expect(job!.status).toBe("done");
    } finally {
      await db.syncJobState.deleteMany({ where: { jobId: SESSION_RENEWAL_JOB_ID } }).catch(() => undefined);
      await db.$disconnect?.();
    }
  });
});

/* ═══════════════════ ثالثاً-فاز ۳ — آینهٔ داده و Fallback هوشمند ═══════════════════ */

describe("DIR-ETERNAL-RESILIENCE · فاز ۳ — آینهٔ پشتیبان و دسترس‌پذیری بالا", () => {
  test("۵-۱) ماژول آینه/سقوط — withSourceFallback + readMirrorSnapshot", () => {
    expect(MIRROR_FALLBACK).toContain("export async function withSourceFallback");
    expect(MIRROR_FALLBACK).toContain("export async function readMirrorSnapshot");
    expect(MIRROR_FALLBACK).toContain("export function isSourceOutage");
    // قطعی مبدأ (شبکه/۵xx/فیوز) قابل-آینه؛ خطای احراز صادقانه بالا می‌آید
    expect(MIRROR_FALLBACK).toContain("if (!isSourceOutage(err)) throw err");
  });

  test("۵-۲) رفتاری — قطعی سرویس مبدا = سروشده از آینه؛ خطای احراز = خطای صادقانه", async () => {
    const { withSourceFallback } = await import("@/lib/integrations/jahat/mirror-fallback");
    const { MelkApiError } = await import("@/lib/melk-api/types");
    // الف) قطعی شبکه (retryable) → داده از آینه
    const outage = withSourceFallback<number>(
      () => { throw new MelkApiError("NETWORK_ERROR", "ارتباط برقرار نشد", 503, true); },
      () => 42,
    );
    const r1 = await outage;
    expect(r1.from).toBe("mirror");
    expect(r1.data).toBe(42);
    expect(r1.reason).toBe("NETWORK_ERROR");
    // ب) خطای احراز (۴۰۱ قطعی) → سقوط به آینه ممنوع — صادقانه بالا می‌آید
    await expect(
      withSourceFallback<number>(
        () => { throw new MelkApiError("UNAUTHORIZED", "اعتبار نشست منقضی شده است", 401, false); },
        () => 42,
      ),
    ).rejects.toThrow();
    // ج) مبدأ زنده → from=source
    const r3 = await withSourceFallback<number>(async () => 7, () => 42);
    expect(r3.from).toBe("source");
    expect(r3.data).toBe(7);
  });

  test("۵-۳) رفتاری — آینهٔ داده: شمار رکورد هر موجودیت×دپارتمان (خوانش خام DB)", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { readMirrorSnapshot } = await import("@/lib/integrations/jahat/mirror-fallback");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    try {
      // یک ردیف نمونهٔ هر موجودیت آینه (آگهی · درخواست · کارشناسان) — پاک‌سازی قانون ۲۰
      const stamp = Date.now();
      await db.expertProfile.deleteMany({ where: { id: `eternal-mirror-${stamp}` } });
      await db.requestRecord.deleteMany({ where: { id: `eternal-mirror-${stamp}` } });
      try {
        await db.expertProfile.create({ data: { id: `eternal-mirror-${stamp}`, tenantId: "melk-tabriz", fullName: "آینهٔ آزمون", active: true } });
      } catch { /* ساخت ردیف درخواست/آگهی با کلیدهای الزامی سخت‌گیر است — شمارش از رکوردهای موجود */ }
      const snap = await readMirrorSnapshot(db);
      // موجودیت‌های آینه فقط از مجموع {آگهی · درخواست · کارشناسان} می‌آیند — صادقانهٔ ساختار
      const VALID = new Set(["listings", "requests", "experts"]);
      for (const r of snap.rows) expect(VALID.has(r.entity)).toBe(true);
      // شمارندهٔ هر موجودیت = جمع سطرهای همان موجودیت (سازگاری درونی)
      for (const entity of VALID) {
        const rowsOf = snap.rows.filter((r) => r.entity === entity);
        const sum = rowsOf.reduce((acc, r) => acc + r.count, 0);
        expect(snap.totals[entity]).toBe(sum);
      }
      expect(typeof snap.capturedAt).toBe("string");
      // ردیف نمونهٔ کارشناس در آینه دیده شد (ذخیره و بازخوانی خام)
      const expertRow = snap.rows.find((r) => r.entity === "experts" && r.tenantId === "melk-tabriz");
      expect(expertRow).toBeTruthy();
      expect((expertRow!.count ?? 0)).toBeGreaterThan(0);
      await db.expertProfile.deleteMany({ where: { id: `eternal-mirror-${stamp}` } });
    } finally {
      await db.$disconnect?.();
    }
  });

  test("۵-۴) برش‌های Worker زیر پوشش آینه — قطعی مبدأ = degradedFromMirror صادقانه (نه خطا/توقف)", () => {
    expect(CATALOG_DAEMON).toContain("withSourceFallback");
    expect(CATALOG_DAEMON).toContain("degradedFromMirror");
    expect(CATALOG_DAEMON).toContain("degradedFromMirror: true, mirrorServed: true");
  });
});
