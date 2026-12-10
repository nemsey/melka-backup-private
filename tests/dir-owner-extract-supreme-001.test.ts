/**
 * تست‌های رگرسیون PN-084 (DIR-OWNER-EXTRACTION-SUPREME · دستور مالک ۱۴۰۵/۰۹/۲۳)
 * ------------------------------------------------------
 * «حکم شورا و دستور اجرایی قاطع — استخراج کامل اطلاعات مالک از دپارتمان‌های سه‌گانه»:
 *   دستور ۱: خزانهٔ اعتبارنامه (فرم تنظیمات → جدول DepartmentCredential · AES-256-GCM · پشتیبان env)
 *   دستور ۲: موتور استخراج owner-extractor.ts (Auto-Login · Registry Crawl · Map & Persist با
 *             kind="owner_sync_from_department" و confidence=1.0)
 *   دستور ۳: KPI «اطلاعات مالک (دپارتمان‌های سه‌گانه)» کاشی M1
 *   دستور ۴: Worker مستقل scripts/run-department-extraction.ts (قانون ۹) + روتهای API
 *
 * قانون ۱۶ (صادقانه): بی‌اعتبارنامه = وضعیت صریح auth_required — عدد جعل نمی‌شود.
 *
 * اجرا: bun test tests/dir-owner-extract-supreme-001.test.ts
 */

import { beforeAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

/* ═══════════ دستور ۱ — خزانهٔ اعتبارنامه (Credential Injection) ═══════════ */

describe("PN-084 · دستور ۱ — خزانهٔ اعتبارنامهٔ دپارتمان‌ها", () => {
  const VAULT = "src/lib/integrations/jahat/department-vault.ts";

  beforeAll(() => {
    // کلید رمزنگاری تست (عین محیط تست package.json: test-only-key-not-a-real-secret)
    if (!process.env.MELK_TOKEN_KEY) process.env.MELK_TOKEN_KEY = "test-only-key-not-a-real-secret";
  });

  test("۱-۱) مدل Prisma: جدول DepartmentCredential با راز رمزنگاری‌شده (AES-256)", () => {
    const schema = read("prisma/schema.prisma");
    expect(schema).toContain("model DepartmentCredential");
    expect(schema).toContain("encSecret");
    expect(schema).toContain("secretKind");
    expect(schema).toContain("auth_failed");
    expect(schema).toContain("AES-256-GCM");
    // مهاجرت روی دیسک
    expect(existsSync(join(ROOT, "prisma/migrations/20261210_pn084_owner_extraction_credentials/migration.sql"))).toBe(true);
  });

  test("۱-۲) خزانه: رمزنگاری AES-256-GCM رفت‌وبرگشت + دامنهٔ مستقل", async () => {
    const { encryptDepartmentSecret, decryptDepartmentSecret } = await import("@/lib/integrations/jahat/department-vault");
    const secret = "P@ssw0rd-کلانشهر-۱۲۳";
    const enc = encryptDepartmentSecret(secret);
    expect(enc).not.toContain(secret);
    expect(decryptDepartmentSecret(enc)).toBe(secret);
    // هر بار IV تازه — متن رمز متفاوت (NOP‌schutz GCM)
    expect(encryptDepartmentSecret(secret)).not.toBe(enc);
    // نامعتبر = null (نه خطا)
    expect(decryptDepartmentSecret("not-base64-!!")).toBeNull();
    expect(decryptDepartmentSecret(null)).toBeNull();
  });

  test("۱-۳) اعتبارسنجی فرم: موبایل ۰۹… + رمز (v2) · توکن (آذرملک v1)", async () => {
    const { validateDepartmentCredentialInput } = await import("@/lib/integrations/jahat/department-vault");
    const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
    const ksh = getJahatDepartment("kalanshahr")!;
    const azm = getJahatDepartment("azarmelk")!;
    // v2: موبایل معتبر + رمز
    expect(validateDepartmentCredentialInput(ksh, { username: "۰۹۱۲۳۴۵۶۷۸۹", password: "x" })).toBeNull();
    expect(validateDepartmentCredentialInput(ksh, { username: "09123456789" })).toContain("رمز عبور");
    expect(validateDepartmentCredentialInput(ksh, { username: "912345678" })).toContain("موبایل");
    // v1 (آذرملک): توکن الزامی — موبایل/رمز پذیرفته نمی‌شود
    expect(validateDepartmentCredentialInput(azm, { username: "09123456789", password: "x" })).toContain("توکن");
    expect(validateDepartmentCredentialInput(azm, { token: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig" })).toBeNull();
  });

  test("۱-۴) روت API خزانه: GET ماسک‌شده · POST ذخیرهٔ امن · DELETE — فقط OWNER", () => {
    expect(existsSync(join(ROOT, "src/app/api/crm/departments/credentials/route.ts"))).toBe(true);
    expect(existsSync(join(ROOT, "src/app/api/v1/crm/departments/credentials/route.ts"))).toBe(true);
    const route = read("src/app/api/crm/departments/credentials/route.ts");
    expect(route).toContain("requireRole(request, \"OWNER\"");
    expect(route).toContain("saveDepartmentCredential");
    expect(route).toContain("listDepartmentCredentialViews");
    expect(route).toContain("deleteDepartmentCredential");
    expect(route).toContain("DEPT_CREDENTIAL_SAVE");
  });

  test("۱-۵) فرم تنظیمات: کارت خزانه با ماسک راز + هشدار قانون ۱۸ (auth_failed)", () => {
    const section = read("src/core/tiles/tiles/settings/DepartmentsSection.tsx");
    expect(section).toContain("data-department-vault-card");
    expect(section).toContain("اعتبارنامهٔ دپارتمان‌ها (خزانهٔ رمزنگاری‌شده AES-256)");
    expect(section).toContain("data-vault-form");
    expect(section).toContain("ذخیرهٔ امن در خزانه");
    expect(section).toContain("data-vault-auth-warning");
    expect(section).toContain("قانون ۱۸");
    // راز خام هرگز در UI نمی‌نشیند — فقط ماسک
    expect(section).not.toContain("vaultPassword.value");
  });
});

/* ═══════════ دستور ۲ — موتور استخراج (Extraction Engine) ═══════════ */

describe("PN-084 · دستور ۲ — owner-extractor.ts", () => {
  const ENGINE = "src/lib/integrations/jahat/owner-extractor.ts";

  test("۲-۱) مسیرهای زندهٔ کشف‌شده (Swagger) + تعادل انسانی قانون ۱۳", () => {
    const engine = read(ENGINE);
    // v2 (کلانشهر/رویال‌ملک) — ورود JWT + رجیستری مالکین
    expect(engine).toContain("loginJahatV2");
    expect(engine).toContain("fetchOwnerRegistryV2");
    expect(engine).toContain("fetchOwnerRegistryV1");
    // قانون ۱۳: تأخیر ۱ تا ۳ ثانیهٔ انسانی
    expect(engine).toContain("HUMAN_DELAY_MIN_MS = 1_000");
    expect(engine).toContain("HUMAN_DELAY_MAX_MS = 3_000");
    expect(engine).toContain("humanDelay");
    // حل اعتبارنامه: بدنه > خزانه > env (پشتیبان)
    expect(engine).toContain("readDepartmentSecret");
    expect(engine).toContain('"vault"');
    expect(engine).toContain('"env"');
  });

  test("۲-۲) kind متمایز دستور: owner_sync_from_department + confidence 1.0", () => {
    const engine = read(ENGINE);
    expect(engine).toContain('kind: "owner_sync_from_department"');
    expect(engine).toContain("confidence: 1.0");
    expect(engine).toContain('source: "department_extraction"');
    // قانون ۴: وصلهٔ غیرتهی (تهی هرگز مقدار پر را بازنویسی نمی‌کند)
    expect(engine).toContain("mergeNonNullUpdate");
  });

  test("۲-۳) قانون ۱۸: 401/403 → auth_failed روی خزانه (نه توقف کل خط)", () => {
    const engine = read(ENGINE);
    expect(engine).toContain("markDepartmentCredentialStatus");
    expect(engine).toContain("authWarning");
    expect(engine).toContain("auth_failed");
    expect(engine).toContain('status === 401 || status === 403');
  });

  test("۲-۴) کتاب‌حساب Worker: SyncJobState dept-extract-* + jobKind متمایز", () => {
    const engine = read(ENGINE);
    expect(engine).toContain("dept-extract-");
    expect(engine).toContain('"owner-extraction"');
    expect(engine).toContain("JobStateService");
    // وضعیت صادقانهٔ بی‌اعتبارنامه
    expect(engine).toContain("auth_required");
  });

  test("۲-۵) بی‌اعتبارنامه (خزانه+env خالی) = auth_required صادقانه — صفر جعل", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const db = new PrismaClient({ datasources: { db: { url: "file:" + join(ROOT, "db/test.db") } } });
    // محیط تست: env دپارتمان‌ها خالی (MELK_DEPT_* حذف موقت)
    const held: Record<string, string | undefined> = {};
    for (const k of Object.keys(process.env).filter((x) => x.startsWith("MELK_DEPT_"))) {
      held[k] = process.env[k];
      delete process.env[k];
    }
    try {
      const { runDepartmentOwnerExtraction } = await import("@/lib/integrations/jahat/owner-extractor");
      const stage = await runDepartmentOwnerExtraction(db, "kalanshahr", { maxPages: 1 });
      expect(stage.ran).toBe(false);
      expect(stage.reason).toBe("auth_required");
      expect(stage.loginError).toContain("اعتبارنامه");
      expect(stage.recordsUpdated).toBe(0);
    } finally {
      for (const [k, v] of Object.entries(held)) if (v !== undefined) process.env[k] = v;
      await db.$disconnect();
    }
  });

  test("۲-۶) حل اعتبارنامهٔ خزانه: ذخیره → autoLogin از خزانه می‌خواند (v1 توکن)", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const db = new PrismaClient({ datasources: { db: { url: "file:" + join(ROOT, "db/test.db") } } });
    const held: Record<string, string | undefined> = {};
    for (const k of Object.keys(process.env).filter((x) => x.startsWith("MELK_DEPT_"))) {
      held[k] = process.env[k];
      delete process.env[k];
    }
    try {
      const { saveDepartmentCredential, readDepartmentSecret, deleteDepartmentCredential } = await import(
        "@/lib/integrations/jahat/department-vault"
      );
      // ذخیرهٔ توکن آزمایشی آذرملک (راز ساختگی — نه اعتبارنامهٔ واقعی)
      const view = await saveDepartmentCredential(db, "azarmelk", { token: "Bearer test-token-abcdef0123456789" });
      expect(view?.configured).toBe(true);
      expect(view?.secretKind).toBe("token");
      expect(view?.secretMask).not.toContain("abcdef"); // ماسک فقط ۳ حرف آخر
      const resolved = await readDepartmentSecret(db, "azarmelk");
      expect(resolved?.secret).toBe("Bearer test-token-abcdef0123456789");
      // autoLogin: لهجهٔ v1 با توکن خزانه → token-direct (بدون تماس شبکه)
      const { autoLoginDepartment } = await import("@/lib/integrations/jahat/owner-extractor");
      const login = await autoLoginDepartment(db, "azarmelk");
      expect(login.ok).toBe(true);
      expect(login.credentialSource).toBe("vault");
      expect(login.loginMode).toBe("token-direct");
      expect(login.token).toBe("Bearer test-token-abcdef0123456789");
      // پاکسازی آزمون (قانون بقای داده: ردیف آزمایشی حذف)
      expect(await deleteDepartmentCredential(db, "azarmelk")).toBe(true);
      const after = await readDepartmentSecret(db, "azarmelk");
      expect(after).toBeNull();
    } finally {
      for (const [k, v] of Object.entries(held)) if (v !== undefined) process.env[k] = v;
      await db.$disconnect();
    }
  });
});

/* ═══════════ دستور ۳ — یکپارچه‌سازی داشبورد (KPI + فیلتر) ═══════════ */

describe("PN-084 · دستور ۳ — KPI کاشی M1 + فیلتر دپارتمان", () => {
  test("۳-۱) KPI ششم: «اطلاعات مالک (دپارتمان‌های سه‌گانه)» + چیپ سه‌گانه", () => {
    const page = read("src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx");
    expect(page).toContain('label={"اطلاعات مالک (دپارتمان‌های سه‌گانه)"}');
    expect(page).toContain("extractBreakdown");
    expect(page).toContain("distinctOwners");
    expect(page).toContain("ownerExtraction");
    // گرید شش‌تایی
    expect(page).toContain("xl:grid-cols-6");
  });

  test("۳-۲) فیلتر «دپارتمان» با چهار مقدار (ملک تبریز + سه‌گانه) — از PN-087", () => {
    const page = read("src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx");
    expect(page).toContain("selectedDepartments");
    expect(page).toContain('label="دپارتمان (چندانتخابی — خالی = هر چهار دپارتمان)"');
    const tenants = read("src/lib/tenants.ts");
    expect(tenants).toContain("ملک تبریز");
    expect(tenants).toContain("کلانشهر");
    expect(tenants).toContain("رویال ملک");
    expect(tenants).toContain("آذرملک");
  });

  test("۳-۳) روت فهرست M1: آمار ownerExtraction (شمار مالکان متمایز + آخرین Worker)", () => {
    const route = read("src/app/api/crm/arm-catalog/listings/route.ts");
    expect(route).toContain("ownerExtractionStats");
    expect(route).toContain("ownerExtraction");
    expect(route).toContain("listings-owner-extraction");
    // مخزن: متد جدید + رابط
    const repo = read("src/core/repositories/prisma/property.repository.ts");
    expect(repo).toContain("async ownerExtractionStats()");
    expect(repo).toContain("distinctOwners");
    expect(repo).toContain("dept-extract-");
    const iface = read("src/core/repositories/interfaces/bulk-write.repository.ts");
    expect(iface).toContain("ownerExtractionStats(): Promise<OwnerExtractionStat[]>");
    expect(iface).toContain("interface OwnerExtractionStat");
  });

  test("۳-۴) شمارش صادقانه از ستون واقعی رکورد (قانون ۱۶ — نه برچسب دسته)", () => {
    const repo = read("src/core/repositories/prisma/property.repository.ts");
    // distinctOwners از groupBy (tenantId × ownerMobile) — متمایز واقعی
    expect(repo).toContain('by: ["tenantId", "ownerMobile"]');
    // باOwnerMobile از groupBy با _count — رکوردهای واقعی دارای موبایل
    expect(repo).toContain("withOwnerMobile");
    const page = read("src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx");
    expect(page).toContain("o.withOwnerMobile");
    expect(page).toContain("o.distinctOwners");
  });
});

/* ═══════════ دستور ۴ — Worker مستقل + روتهای اجرا ═══════════ */

describe("PN-084 · دستور ۴ — Worker استخراج (قانون ۹)", () => {
  test("۴-۱) اسکریپت Worker: scripts/run-department-extraction.ts با شواهد خروجی", () => {
    expect(existsSync(join(ROOT, "scripts/run-department-extraction.ts"))).toBe(true);
    const script = read("scripts/run-department-extraction.ts");
    expect(script).toContain("runAllDepartmentsOwnerExtraction");
    expect(script).toContain("runDepartmentOwnerExtraction");
    expect(script).toContain("--department");
    expect(script).toContain("PN-084-OWNER-EXTRACTION-SUPREME");
    expect(script).toContain("owners-extracted.md");
    expect(script).toContain("extraction-run.json");
    // صادقانه: خروجی صفر-مالک صریح در بی‌اعتبارنامه
    expect(script).toContain("هیچ مالکی استخراج نشد");
  });

  test("۴-۲) روت اجرای Worker: spawn مستقل detached (قانون ۹ — صفر-قطعی سرور)", () => {
    expect(existsSync(join(ROOT, "src/app/api/crm/departments/owner-extraction/route.ts"))).toBe(true);
    expect(existsSync(join(ROOT, "src/app/api/v1/crm/departments/owner-extraction/route.ts"))).toBe(true);
    const route = read("src/app/api/crm/departments/owner-extraction/route.ts");
    expect(route).toContain('requireRole(request, "OWNER"');
    expect(route).toContain('spawn("bun"');
    expect(route).toContain("detached: true");
    expect(route).toContain("child.unref()");
    expect(route).toContain("scripts/run-department-extraction.ts");
    expect(route).toContain("readOwnerCoverage");
  });

  test("۴-۳) JOB_IDS رجیستری: سه ردیف dept-extract-*", () => {
    const jobs = read("src/lib/melk-api/job-state.ts");
    expect(jobs).toContain('deptExtractKalanshahr: "dept-extract-kalanshahr"');
    expect(jobs).toContain('deptExtractRoyalmelk: "dept-extract-royalmelk"');
    expect(jobs).toContain('deptExtractAzarmelk: "dept-extract-azarmelk"');
    expect(jobs).toContain('"owner-extraction"');
  });

  test("۴-۴) تنظیمات: دکمهٔ اجرای Worker + وضعیت هر دپارتمان", () => {
    const section = read("src/core/tiles/tiles/settings/DepartmentsSection.tsx");
    expect(section).toContain("data-owner-extraction-card");
    expect(section).toContain("data-owner-extraction-run");
    expect(section).toContain("/api/crm/departments/owner-extraction");
    expect(section).toContain("اجرای Worker استخراج");
  });
});
