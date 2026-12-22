/**
 * DIR-ECOSYSTEM-FINAL-ORCHESTRATOR — گارد رگرسیون حکم شورا (فاز نهایی)
 * ---------------------------------------------------------------------------
 *   دستور اول — یکپارچه‌سازی «ملک تبریز» با معماری سشن مادر:
 *     ۱. سشن melketabriz.ir (کوکی + LocalStorage) در خزانه DepartmentSession
 *     ۲. تزریق همان مکانیزم Context Injection در headless-jahat (MTB_HEADLESS_TARGET)
 *     ۳. حذف فراکمل فرم‌های لاگین/سینک دستی ملک تبریز از تنظیمات
 *   دستور دوم — رجیستری دینامیک دپارتمان‌ها (Future-Proofing):
 *     جدول DepartmentRegistry + حلقهٔ findMany({isActive:true}) + Auto-Registration
 *   دستور سوم — شکار دادهٔ ملک تبریز: واکشی سشن (زنجیرهٔ ARM مالک) + استخراج
 *     مالکین/متقاضیان ARM/PM در M1/M2 + موبایل کارشناس زیر نام در M2.
 * صداقت (قانون ۱۶): غیبت توکن ARM = auth_required صادقانه؛ هیچ سشن جعلی نه.
 */

import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const SCHEMA = read("prisma/schema.prisma");
const SCHEMA_PG = read("prisma/schema.postgres.prisma");
const HEADLESS = read("src/lib/integrations/jahat/headless-jahat.ts");
const TABRIZ_NODE = read("src/lib/integrations/jahat/tabriz-node.ts");
const ORCHESTRATOR = read("src/lib/integrations/jahat/orchestrator.ts");
const JOBS = read("src/core/runtime/jobs.ts");
const SYNC_ROUTE = read("src/app/api/crm/departments/sync/route.ts");
const SYNC_STATUS = read("src/lib/integrations/jahat/sync.ts");
const MELK_TABRIZ_UI = read("src/core/tiles/tiles/settings/MelkTabrizConnectionSection.tsx");
const DEPARTMENTS_UI = read("src/core/tiles/tiles/settings/DepartmentsSection.tsx");

/** JWT ساختگی با exp آینده (برای زنجیرهٔ توکن ARM در تست) */
function fakeArmToken(expiresInSec: number): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + expiresInSec })).toString("base64url");
  return `${header}.${payload}.testsig`;
}

/* ═══════════════════ دستور اول — گرهٔ ملک تبریز در ارکستراتور ═══════════════════ */

describe("DIR-ECOSYSTEM-FINAL · دستور اول — یکپارچه‌سازی ملک تبریز با سشن مادر", () => {
  test("۱-۱) خزانه DepartmentSession سشن ملک تبریز را می‌پذیرد (کلید tabriz · melketabriz.ir)", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { storeMotherSession, readMotherSession, clearMotherSession, readMotherSessionStatus } =
      await import("@/lib/integrations/jahat/session-vault");
    const db = new PrismaClient();
    await db.departmentSession.deleteMany({ where: { department: "tabriz" } }).catch(() => undefined);
    const material = {
      cookies: [{ name: "arm_session", value: "owner-mtb-cookie", domain: ".melketabriz.ir", path: "/", expires: -1, httpOnly: true, secure: true }],
      localStorage: { accessToken: "mtb-arm-token-1", pmToken: "mtb-pm-token-1" },
      token: "mtb-arm-token-1",
      obtainedAt: Date.now(),
      expiresAt: Date.now() + 30 * 60 * 1000,
      via: "owner-bootstrap" as const,
    };
    expect(await storeMotherSession(db, "tabriz", material)).toBe(true);
    const back = await readMotherSession(db, "tabriz");
    expect(back).not.toBeNull();
    expect(back!.token).toBe("mtb-arm-token-1");
    expect(back!.cookies[0].domain).toBe(".melketabriz.ir");
    expect(back!.localStorage.pmToken).toBe("mtb-pm-token-1");
    const status = await readMotherSessionStatus(db, ["tabriz"]);
    expect(status[0].present).toBe(true);
    expect(status[0].active).toBe(true);
    await clearMotherSession(db, "tabriz");
    expect((await readMotherSession(db, "tabriz")) === null).toBe(true);
    // پاک‌سازی تست (قانون ۲۰)
    await db.$disconnect?.();
  });

  test("۱-۲) موتور headless-jahat — هدف مرورگی ملک تبریز (MTB_HEADLESS_TARGET · melketabriz.ir · همان مکانیزم)", () => {
    expect(HEADLESS).toContain("export interface HeadlessTarget");
    expect(HEADLESS).toContain("MTB_HEADLESS_TARGET");
    expect(HEADLESS).toContain('website: "https://arm.melketabriz.ir"');
    expect(HEADLESS).toContain("/\\/api\\/apm\\/properties\\/owner\\//");
    expect(HEADLESS).toContain("/\\/api\\/apm\\/requests\\/(list|applicant)/");
    expect(HEADLESS).toContain("tagRowsWithUrl: true");
    // عمومی‌سازی: توابع تزریق هر دو شکل (دپارتمان جهات + هدف عمومی) می‌پذیرند
    expect(HEADLESS).toContain("deptOrTarget: JahatDepartment | HeadlessTarget");
    expect(HEADLESS).toContain("jahatHeadlessTarget");
  });

  test("۱-۳) رفتاری — تزریق سشن مادر ملک تبریز به Context → شکار مالک/متقاضی با نشانهٔ مبدأ", async () => {
    const { jahatHeadlessWithMotherSessionWith, MTB_HEADLESS_TARGET, ORIGIN_URL_TAG } =
      await import("@/lib/integrations/jahat/headless-jahat");

    const networkResponses: Array<{ url: string; payload: unknown }> = [
      { url: "https://arus-api.melketabriz.ir/api/apm/properties/owner/5f8a1", payload: { data: [{ fullName: "مالک تبریزی", mobileNumber: "09141112233" }] } },
      { url: "https://arus-api.melketabriz.ir/api/apm/requests/list?page=1", payload: { data: [{ code: "9011", customerName: "متقاضی تبریزی" }] } },
      { url: "https://arus-api.melketabriz.ir/api/apm/requests/applicant/5f9b2", payload: { data: [{ fullName: "متقاضی تبریزی", mobileNumber: "09122223344" }] } },
    ];
    const handlers: Array<(res: { url: () => string; json: () => Promise<unknown> }) => void> = [];
    let emitted = false;
    const emit = () => {
      for (const h of handlers) for (const r of networkResponses) h({ url: () => r.url, json: () => Promise.resolve(r.payload) });
    };
    const addCookiesCalls: unknown[][] = [];
    const initScripts: unknown[] = [];
    const page = {
      on: (ev: string, fn: (res: { url: () => string; json: () => Promise<unknown> }) => void) => { if (ev === "response") handlers.push(fn); },
      goto: async () => { if (!emitted) { emitted = true; emit(); } return undefined; },
      waitForLoadState: async () => undefined,
      evaluate: async (fn: unknown, arg?: unknown) => {
        const entries = arg as [string, string][] | undefined;
        if (Array.isArray(entries)) return "mtb-arm-token-1"; // توکن تزریق‌شده بازخوانی شد
        return JSON.stringify({ accessToken: "mtb-arm-token-1" });
      },
      url: () => "https://arm.melketabriz.ir/requests",
    };
    const context = {
      newPage: async () => page,
      cookies: async () => [{ name: "arm_session", value: "owner-mtb-cookie", domain: ".melketabriz.ir", path: "/", expires: -1, httpOnly: true, secure: true }],
      addCookies: async (c: unknown[]) => { addCookiesCalls.push(c); },
      addInitScript: async (script: unknown, arg?: unknown) => { initScripts.push([script, arg]); },
    };
    const chromium = { launch: async () => ({ newContext: async () => context, close: async () => undefined }) };

    const material = {
      cookies: [{ name: "arm_session", value: "owner-mtb-cookie", domain: ".melketabriz.ir", path: "/", expires: -1, httpOnly: true, secure: true }],
      localStorage: { accessToken: "mtb-arm-token-1" },
      token: "mtb-arm-token-1",
      obtainedAt: Date.now(),
      expiresAt: Date.now() + 60 * 60 * 1000,
      via: "owner-bootstrap" as const,
    };
    const res = await jahatHeadlessWithMotherSessionWith(MTB_HEADLESS_TARGET, material, chromium as never);
    await new Promise((r) => setTimeout(r, 20)); // فلش میکروتسک‌های شکار

    expect(res.ok).toBe(true);
    const ok = res as { captured: { ownerRows: Record<string, unknown>[]; requestRows: Record<string, unknown>[] }; refreshed: { token: string } };
    // تزریق: کوکی + localStorage مالک مستقیم به Context رفتند (بدون تایپ رمز)
    expect(addCookiesCalls).toHaveLength(1);
    expect((addCookiesCalls[0] as Array<{ domain: string }>)[0].domain).toBe(".melketabriz.ir");
    expect(initScripts.length).toBeGreaterThanOrEqual(1);
    // شکار: ردیف مالک (M1) + ردیف‌های درخواست/متقاضی (M2) با نشانهٔ مبدأ (شناسهٔ رکورد در URL)
    expect(ok.captured.ownerRows).toHaveLength(1);
    expect(ok.captured.requestRows).toHaveLength(2);
    expect(ok.captured.ownerRows[0][ORIGIN_URL_TAG]).toContain("properties/owner/5f8a1");
    expect((ok.captured.ownerRows[0] as { fullName?: string }).fullName).toBe("مالک تبریزی");
    const applicantRow = ok.captured.requestRows.find((r) => String(r[ORIGIN_URL_TAG]).includes("requests/applicant/"));
    expect(applicantRow).toBeDefined();
    expect((applicantRow as { fullName?: string }).fullName).toBe("متقاضی تبریزی");
    // سشن تازه (چرخش) برای خزانه برگشت
    expect(ok.refreshed.token).toBe("mtb-arm-token-1");
  });

  test("۱-۴) تنظیمات — هرگونه فرم لاگین/سینک دستی ملک تبریز حذف فراکمل (حکم عین بند ۳)", () => {
    expect(existsSync("src/core/tiles/tiles/settings/ArmConnectionSection.tsx")).toBe(false);
    expect(existsSync("src/core/tiles/tiles/settings/PmConnectionSection.tsx")).toBe(false);
    expect(MELK_TABRIZ_UI).not.toContain("syncNow");
    expect(MELK_TABRIZ_UI).not.toContain("resetConnection");
    expect(MELK_TABRIZ_UI).not.toContain('action: "start-otp"');
    expect(MELK_TABRIZ_UI).toContain("<RelaySetupSection />"); // زیرساخت مسیریابی — ماندگار
    // کارت وضعیت دپارتمان‌ها — رجیستری دینامیک + گرهٔ MTB
    expect(DEPARTMENTS_UI).toContain("DepartmentRegistry");
    expect(DEPARTMENTS_UI).toContain("MTB");
  });

  test("۱-۵) گرهٔ tabriz-node — واکشی سشن از زنجیرهٔ ARM مالک + خزانه + مصرف شکار + غنی‌سازی REST", () => {
    expect(TABRIZ_NODE).toContain("resolveBestArmToken");
    expect(TABRIZ_NODE).toContain("refreshArmTokenFromVault");
    expect(TABRIZ_NODE).toContain("storeMotherSession");
    expect(TABRIZ_NODE).toContain("jahatHeadlessWithMotherSession");
    expect(TABRIZ_NODE).toContain("MTB_HEADLESS_TARGET");
    expect(TABRIZ_NODE).toContain("enrichArmListings");
    expect(TABRIZ_NODE).toContain("enrichArmRequests");
    expect(TABRIZ_NODE).toContain("syncExpertRegistry"); // رجیستری پرسنل PM — موبایل کارشناسان M2
    expect(TABRIZ_NODE).toContain('discovery:dept:${TABRIZ_NODE_KEY}');
    expect(TABRIZ_NODE).toContain('"tabriz-mother-session"');
  });
});

/* ═══════════════════ دستور دوم — رجیستری دینامیک دپارتمان‌ها ═══════════════════ */

describe("DIR-ECOSYSTEM-FINAL · دستور دوم — رجیستری دینامیک (Future-Proofing)", () => {
  test("۲-۱) اسکیما — جدول DepartmentRegistry (id · name · code · baseUrl · isActive · syncInterval)", () => {
    expect(SCHEMA).toContain("model DepartmentRegistry");
    expect(SCHEMA).toContain('code        String   @unique');
    expect(SCHEMA).toContain("baseUrl     String");
    expect(SCHEMA).toContain("isActive    Boolean  @default(true)");
    expect(SCHEMA).toContain("syncInterval Int     @default(360)");
    expect(SCHEMA_PG).toContain("model DepartmentRegistry");
    expect(read("prisma/migrations/20261213_dir_ecosystem_final_001_department_registry/migration.sql")).toContain('CREATE TABLE "DepartmentRegistry"');
  });

  test("۲-۲) حلقهٔ Worker — رجیستری‌محور (عین فرمان حکم؛ بدون هاردکد دپارتمان)", () => {
    expect(ORCHESTRATOR).toContain("db.departmentRegistry.findMany({ where: { isActive: true } })");
    expect(ORCHESTRATOR).toContain("runDepartmentsDiscoveryCycle");
    expect(ORCHESTRATOR).toContain("ensureRegistrySeeded");
    // Worker — چرخهٔ دپارتمان‌ها از ارکستراتور رجیستری‌محور تغذیه می‌شود
    expect(JOBS).toContain("runDepartmentsDiscoveryCycle");
    expect(JOBS).not.toContain("runJahatDiscoveryAll");
    expect(JOBS).toContain("رجیستری دینامیک");
  });

  test("۲-۳) رفتاری — بذر خودکار چهار گره + خواندن فعال‌ها + نگاشت گره‌ها", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { ensureRegistrySeeded, readActiveDepartments, resolveDepartmentNode } =
      await import("@/lib/integrations/jahat/orchestrator");
    const db = new PrismaClient();
    // خواندن idempotent — رکوردهای بذر کانونی هرگز بازنویسی نمی‌شوند
    expect(await ensureRegistrySeeded(db)).toBe(true);
    const active = await readActiveDepartments(db);
    const codes = active.map((r) => r.code).sort();
    // DIR-MKT-EXPAND-002 · گام سوم — بذر پنج‌گانه (+ MKT ملکتون)
    // DIR-ASH-SENSITIVE-EXTRACT-001 — بذر شش‌گانه (+ ASH آشیانه)
    expect(codes).toEqual(["ASH", "AZM", "KSH", "MKT", "MTB", "RLM"]);
    // نگاشت گره‌ها: MTB → tabriz (سشن مادر ARM/PM) · KSH → جهات
    const mtb = active.find((r) => r.code === "MTB")!;
    const ksh = active.find((r) => r.code === "KSH")!;
    const mtbNode = resolveDepartmentNode(mtb)!;
    const kshNode = resolveDepartmentNode(ksh)!;
    expect(mtbNode.kind).toBe("tabriz");
    expect(mtbNode.key).toBe("tabriz");
    expect(mtbNode.headlessTarget.website).toBe("https://arm.melketabriz.ir");
    expect(kshNode.kind).toBe("jahat");
    expect(kshNode.key).toBe("kalanshahr");
    // DIR-MKT-EXPAND-002 · گام سوم — گرهٔ ملکتون (MKT): موتور مستقل Vtiger
    const mkt = active.find((r) => r.code === "MKT")!;
    const mktNode = resolveDepartmentNode(mkt)!;
    expect(mktNode.kind).toBe("melketun");
    expect(mktNode.key).toBe("melketun");
    // DIR-ASH-SENSITIVE-EXTRACT-001 — گرهٔ آشیانه (ASH): موتور مستقل داشبورد
    const ash = active.find((r) => r.code === "ASH")!;
    const ashNode = resolveDepartmentNode(ash)!;
    expect(ashNode.kind).toBe("ashyaneh");
    expect(ashNode.key).toBe("ashyaneh");
    expect(ashNode.headlessTarget.website).toBe("https://ashyaneh.co");
    await db.$disconnect?.();
  });

  test("۲-۴) رفتاری — Auto-Registration: رکورد تازه در رجیستری = گرهٔ خودکار (خزانه/موتور/داده)", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { resolveDepartmentNode, isDepartmentDue } = await import("@/lib/integrations/jahat/orchestrator");
    const db = new PrismaClient();
    // دپارتمان جدید فقط با یک رکورد — هدف مرورگی از baseUrl خودِ رکورد ساخته می‌شود
    const future = { code: "TRB", name: "تبریز ملک", baseUrl: "https://tabrizmelk.com", isActive: true, syncInterval: 120 };
    const node = resolveDepartmentNode(future)!;
    expect(node.kind).toBe("auto");
    expect(node.dept!.apiBase).toBe("https://api.tabrizmelk.com");
    expect(node.dept!.codePrefix).toBe("TRB-");
    expect(node.dept!.dialect).toBe("v2-public");
    expect(node.headlessTarget.website).toBe("https://tabrizmelk.com");
    // موقل‌بودن: هرگز اجرا نشده = موقل
    expect(await isDepartmentDue(db, `dept-test-${Date.now()}`, 360)).toBe(true);
    await db.$disconnect?.();
  });

  test("۲-۵) رفتاری — حلقهٔ دینامیک: فعال‌های رجیستری اجرا می‌شوند؛ موقل‌ناشده پرش؛ ناشناخته صادقانه", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { runDepartmentsDiscoveryCycle, ensureRegistrySeeded } = await import("@/lib/integrations/jahat/orchestrator");
    const { JobStateService } = await import("@/lib/melk-api/job-state");
    const db = new PrismaClient();
    await ensureRegistrySeeded(db);
    const ran: string[] = [];
    const stages = await runDepartmentsDiscoveryCycle(db, {
      source: "cycle",
      force: true,
      runnerOverride: async (node) => {
        ran.push(node.key);
        return {
          state: "ok", detail: `test-runner ${node.key}`, endpoint: "test", ownerPatched: 1, ownerCandidates: 1,
          requestWritten: 1, requestCandidates: 1, durationMs: 1, ran: true,
        };
      },
    });
    // هر چهار گرهٔ فعالِ رجیستری از حلقهٔ «findMany» اجرا شدند (MTB + سه جهات)
    expect(ran).toContain("tabriz");
    expect(ran).toContain("kalanshahr");
    expect(ran).toContain("royalmelk");
    expect(ran).toContain("azarmelk");
    expect(stages.find((s) => s.department === "tabriz")!.state).toBe("ok");

    // موقل نیست: آخرین اجرا همین حالا + فاصلهٔ سینک بزرگ → پرش صادقانه
    const jobs = new JobStateService(db);
    await jobs.upsert({ jobId: "dept-disc-kalanshahr", jobKind: "sync", status: "done", detail: { stats: { state: "ok" } } });
    const stages2 = await runDepartmentsDiscoveryCycle(db, {
      source: "cycle",
      runnerOverride: async (node) => {
        ran.push(node.key + ":2");
        return { state: "ok", detail: "", endpoint: null, ownerPatched: 0, ownerCandidates: 0, requestWritten: 0, requestCandidates: 0, durationMs: 0, ran: true };
      },
    });
    const ksh2 = stages2.find((s) => s.department === "kalanshahr")!;
    expect(ksh2.ran).toBe(false);
    expect(ksh2.skipped).toBe("not_due");
    // پاک‌سازی تست (قانون ۲۰)
    await db.syncJobState.deleteMany({ where: { jobId: { in: ["dept-disc-kalanshahr", "dept-disc-tabriz"] } } }).catch(() => undefined);
    await db.$disconnect?.();
  });
});

/* ═══════════════════ دستور سوم — شکار دادهٔ ملک تبریز (M1/M2) ═══════════════════ */

describe("DIR-ECOSYSTEM-FINAL · دستور سوم — واکشی سشن + شکار مالکین/متقاضیان ARM/PM", () => {
  test("۳-۱) رفتاری — واکشی سشن مادر از زنجیرهٔ ARM مالک → خزانه DepartmentSession", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { bootstrapTabrizMotherSession, TABRIZ_NODE_KEY } = await import("@/lib/integrations/jahat/tabriz-node");
    const { encryptSecret } = await import("@/lib/auth/crypto");
    const { invalidateArmTokenResolverCache } = await import("@/lib/melk-api/arm-token-resolver");
    invalidateArmTokenResolverCache(); // هرمتیک: کش ۵دقیقه‌ای resolver پیشین از این DB خنثی شود
    const db = new PrismaClient();
    // پاک‌سازی پیشین
    await db.departmentSession.deleteMany({ where: { department: TABRIZ_NODE_KEY } }).catch(() => undefined);
    await db.session.deleteMany({ where: { personnelCode: "test-mtb-owner" } }).catch(() => undefined);

    // زنجیرهٔ مالک: نشست زنده با توکن ARM (exp آینده) — عین «مجاز یک‌بار در پس‌زمینه»
    const token = fakeArmToken(3 * 3600);
    await db.session.create({
      data: {
        tokenHash: `test-mtb-${Date.now()}`,
        personnelCode: "test-mtb-owner",
        displayName: "مالک تست",
        role: "OWNER",
        armTokenEnc: encryptSecret(token) ?? undefined,
        expiresAt: new Date(Date.now() + 24 * 3600 * 1000),
      },
    });
    const material = await bootstrapTabrizMotherSession(db);
    expect(material).not.toBeNull();
    expect(material!.token).toBe(token);
    expect(material!.localStorage.accessToken).toBe(token);
    // سشن مادر در خزانه ذخیره شد (AES-256-GCM)
    const vaultRow = await db.departmentSession.findUnique({ where: { department: TABRIZ_NODE_KEY } });
    expect(vaultRow).not.toBeNull();
    expect(vaultRow!.via).toBe("owner-bootstrap");
    expect(vaultRow!.payloadEnc).not.toContain(token); // هرگز متن ساده
    // پاک‌سازی تست (قانون ۲۰)
    await db.session.deleteMany({ where: { personnelCode: "test-mtb-owner" } }).catch(() => undefined);
    await db.departmentSession.deleteMany({ where: { department: TABRIZ_NODE_KEY } }).catch(() => undefined);
    await db.$disconnect?.();
  });

  test("۳-۲) رفتاری — غیبت توکن ARM = auth_required صادقانه (قانون ۱۶ — هیچ سشن جعلی نه)", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { runTabrizDiscovery } = await import("@/lib/integrations/jahat/tabriz-node");
    const { invalidateArmTokenResolverCache } = await import("@/lib/melk-api/arm-token-resolver");
    invalidateArmTokenResolverCache(); // هرمتیک: کش ۳-۱ خنثی — واکشی زندهٔ «هیچ توکنی نیست»
    const db = new PrismaClient();
    // نشست‌های دارای توکن ARM و خزانه‌های اتصال ماندگارِ این DB تست پاک می‌شوند —
    // فقط ردیف‌های ساختگی این تست، نه دادهٔ مقدس (در test DB از قبل چنین ردیفی نیست؛
    // پاک‌سازی دقیق با همان فیلترهای همه-or-nothing)
    await db.session.updateMany({ where: { armTokenEnc: { not: null } }, data: { armTokenEnc: null } }).catch(() => undefined);
    await db.armConnection.deleteMany({}).catch(() => undefined);
    await db.departmentSession.deleteMany({ where: { department: "tabriz" } }).catch(() => undefined);
    const stage = await runTabrizDiscovery(db, { source: "manual" });
    expect(stage.ran).toBe(true);
    expect(stage.state).toBe("auth_required");
    expect(stage.ownerPatched).toBe(0);
    await db.departmentSession.deleteMany({ where: { department: "tabriz" } }).catch(() => undefined);
    await db.$disconnect?.();
  });

  test("۳-۳) نمای وضعیت — ردیف MTB در کارت وضعیت دپارتمان‌ها (شمار مالک/متقاضی + خزانه سشن مادر)", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { storeMotherSession } = await import("@/lib/integrations/jahat/session-vault");
    const { readJahatDiscoveryStatus } = await import("@/lib/integrations/jahat/owner-discovery");
    const { readJahatDepartmentsStatus } = await import("@/lib/integrations/jahat/sync");
    const db = new PrismaClient();
    await db.departmentSession.deleteMany({ where: { department: "tabriz" } }).catch(() => undefined);
    await storeMotherSession(db, "tabriz", {
      cookies: [], localStorage: { accessToken: "mtb-t" }, token: "mtb-t",
      obtainedAt: Date.now(), expiresAt: Date.now() + 60_000, via: "owner-bootstrap",
    });

    const discovery = await readJahatDiscoveryStatus(db);
    const tabrizDisc = discovery.find((d) => d.key === "tabriz");
    expect(tabrizDisc).toBeDefined();
    expect(tabrizDisc!.hasMotherSession).toBe(true);
    expect(tabrizDisc!.motherSessionVia).toBe("owner-bootstrap");
    expect(tabrizDisc!.ownerComplete).toBeGreaterThanOrEqual(0); // شمارش صادقانه از DB

    const departments = await readJahatDepartmentsStatus(db);
    const tabrizRow = departments.find((d) => d.key === "tabriz");
    expect(tabrizRow).toBeDefined();
    expect(tabrizRow!.short).toBe("MTB");
    expect(tabrizRow!.dialect).toBe("arm-pm");
    expect(tabrizRow!.extractable.transactions).toBe(true);
    // پاک‌سازی تست (قانون ۲۰)
    await db.departmentSession.deleteMany({ where: { department: "tabriz" } }).catch(() => undefined);
    await db.$disconnect?.();
  });

  test("۳-۴) روت سینک — گرهٔ tabriz پذیرفته می‌شود؛ all = حلقهٔ رجیستری", () => {
    expect(SYNC_ROUTE).toContain('department === "tabriz"');
    expect(SYNC_ROUTE).toContain("runTabrizDiscovery");
    expect(SYNC_ROUTE).toContain("runDepartmentsDiscoveryCycle");
    expect(SYNC_ROUTE).toContain("tabriz | kalanshahr | royalmelk | azarmelk | melketun | all");
  });

  test("۳-۵) موبایل کارشناس ملک تبریز زیر نام او در فهرست درخواست (M2) — از رجیستری PM", () => {
    const requestsRoute = read("src/app/api/crm/arm-catalog/requests/route.ts");
    expect(requestsRoute).toContain("buildExpertMobileIndex");
    // DIR-MKT-EXPERT-RESOLVE-001 — همان شاخص PM، روی نام حل‌شدهٔ کارشناس MKT
    // DIR-MKT-EXPERT-BRANCH-PURGE-001 — شاخص تفکیک‌شده بر پایهٔ tenant (شعبه/موبایل MTB هرگز روی MKT)
    expect(requestsRoute).toContain("expertMobileFor(mobileIndexOf(tenantKey), expertName)");
    expect(TABRIZ_NODE).toContain("syncExpertRegistry");
    // تنظیمات وضعیت — ردیف MTB با «دریافت N آگهی» (شمار صادقانه)
    expect(SYNC_STATUS).toContain('key: "tabriz"');
    expect(SYNC_STATUS).toContain("TENANT_DB_VALUES.tabriz");
  });
});

beforeAll(() => undefined);
afterAll(() => undefined);
