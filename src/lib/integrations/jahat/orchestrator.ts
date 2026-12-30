/**
 * orchestrator.ts — «ارکستراتور کاملاً دینامیک دپارتمان‌ها»
 * DIR-ECOSYSTEM-FINAL-ORCHESTRATOR (دستور دوم · حکم شورا — Future-Proofing)
 * ---------------------------------------------------------------------------
 * «اکوسیستم ملکا در آینده ده‌ها دپارتمان جدید خواهد داشت. ما نمی‌توانیم کدها را
 *   برای هر دپارتمان جدیدی که اضافه می‌شود، دستی تغییر دهیم. سیستم باید خودش
 *   با دپارتمان‌های جدید «هم‌زیست» شود.»
 *
 *   ۱) جدول DepartmentRegistry (id · name · code · baseUrl · isActive ·
 *      syncInterval) — منبع حقیقت گره‌های اکوسیستم؛
 *   ۲) حلقهٔ دینامیک: «const activeDepartments = await
 *      db.departmentRegistry.findMany({ where: { isActive: true } })» — هیچ
 *      دپارتمانی در چرخه هاردکد نیست؛ هر گرهٔ فعالِ موقل (syncInterval) چرخهٔ
 *      کشف و تزریق سشن خودش را می‌گیرد؛
 *   ۳) ثبت خودکار (Auto-Registration): دپارتمان جدید = فقط یک رکورد در همین
 *      جدول — سیستم خودکار برای آن Session Vault می‌سازد (DepartmentSession)،
 *      موتور Playwright را فعال می‌کند و داده‌اش را در M1/M2 می‌نشاند.
 *
 * نگاشت گره‌ها (resolveDepartmentNode):
 *   · MTB → گرهٔ ملک تبریز (tabriz-node.ts — سشن ARM/PM مالک)؛
 *   · KSH/RLM/AZM → دپارتمان‌های جهات (owner-discovery.ts)؛
 *   · کد جدید → گرهٔ خانوادهٔ جهات (سایت‌های سفید-برچسب پلتفرم) — هدف مرورگی
 *      از baseUrl رکورد ساخته می‌شود؛ اعتبارنامه از خزانهٔ env همان کد خوانده
 *      می‌شود (MELK_DEPT_<CODE>_*)؛ نخستین ورود موفق، سشن مادر را در خزانه
 *      ذخیره می‌کند و از آن پس Worker فقط سشن را تزریق می‌کند.
 *
 * صداقت (قانون ۱۶ + ۱۸): جدول رجیستری در دسترس نبود → چرخه با همان گره‌های
 * شناخته‌شدهٔ ثابت ادامه می‌دهد (fall-back صادقانه)؛ شکست یک گره بقیه را
 * نمی‌شکند؛ گرهٔ ناشناخته صادقانه گزارش می‌شود.
 */

import type { PrismaClient } from "@prisma/client";
import { db as defaultDb } from "@/lib/db";
import { JobStateService } from "@/lib/melk-api/job-state";
import { TENANT_FA_FULL, tenantFaToKey } from "@/lib/tenants";
import { getJahatDepartment, type JahatDepartment } from "./departments";
import { discoveryJobId, runJahatDiscoveryForDept, runJahatOwnerDiscovery, type DiscoveryStageStats } from "./owner-discovery";
import { runTabrizDiscovery, TABRIZ_NODE_KEY } from "./tabriz-node";
import { jahatHeadlessTarget, MTB_HEADLESS_TARGET, type HeadlessTarget } from "./headless-jahat";
// DIR-HYPER-RESILIENCE-002 — فيوز + نامهٔ مرده (جداسازی خطای هر گره)
import { runWithBulkhead } from "./circuit-breaker";
import { enqueueDLQ } from "./dlq";
// DIR-MKT-EXPAND-002 · گام سوم — موتور مستقل ملکتون (Vtiger CRM — غیر جهات)
import { runMktSync, type MktSyncStats } from "../melketun/mkt-connector";
// DIR-ASH-SENSITIVE-EXTRACT-001 — موتور مستقل آشیانه (ASP.NET Core MVC — غیر جهات)
import { runAshSensitiveExtraction, type AshSyncStats } from "../ashyaneh/ashyaneh-connector";

/**
 *(DIR-MKT-EXPAND-002) — آداپتور گرهٔ ملکتون: آمار سینک MKT (M1/M2/M4) →
 * DiscoveryStageStats حلقهٔ رجیستری (نگاشت صادقانهٔ فیلدها؛
 * ownerPatched = M1 · requestWritten = M2 · endpoint = مسیر ماژول CRM).
 */
async function runMelketunNode(
  dbParam: PrismaClient | null,
  source: "auto" | "manual" | "cycle",
): Promise<DiscoveryStageStats & { ran: boolean }> {
  const s: MktSyncStats = await runMktSync(dbParam, { source });
  return {
    state: s.state,
    detail: s.detail,
    endpoint: "https://melketun.app (Vtiger Inertia — Melketunfilingplus · Potentials · specialists)",
    ownerPatched: s.listingsWritten,
    ownerCandidates: s.listingsCandidates,
    requestWritten: s.requestWritten,
    requestCandidates: s.requestCandidates,
    durationMs: s.durationMs,
    ran: s.ran,
  };
}

/**
 * (DIR-ASH-SENSITIVE-EXTRACT-001 · شاهکار ASH) — آداپتور گرهٔ آشیانه:
 * استخراج حساس M1 (ستون مالک + ستون آدرس) + M2 (درخواست بازدید با ستون متقاضی)
 * از داشبورد ahyaneh.co → DiscoveryStageStats حلقهٔ رجیستری (نگاشت صادقانه).
 */
async function runAshyanehNode(
  dbParam: PrismaClient | null,
  source: "auto" | "manual" | "cycle",
): Promise<DiscoveryStageStats & { ran: boolean }> {
  const s: AshSyncStats = await runAshSensitiveExtraction(dbParam, { source });
  return {
    state: s.state,
    detail: s.detail,
    endpoint: "https://ashyaneh.co (ASP.NET Core MVC — Dashboard/Properties · Dashboard/VisitRequests)",
    ownerPatched: s.ownerPatched + s.ownerCreated,
    ownerCandidates: s.ownerRowsSeen,
    requestWritten: s.requestWritten,
    requestCandidates: s.requestRowsSeen,
    durationMs: s.durationMs,
    ran: s.ran,
  };
}

/** ردیف رجیستری دپارتمان — عین مدل DepartmentRegistry (بدون id/تاریخ) */
export interface DepartmentRegistryRow {
  code: string;
  name: string;
  baseUrl: string;
  /** DIR-MKT-EXPAND-002 · گام سوم — وب‌سایت عمومی دپارتمان (MKT: melketun.com) */
  publicSite?: string | null;
  /** DIR-MKT-EXPAND-002 · گام سوم — روش احراز هویت (username_password برای MKT · null = OTP) */
  authMethod?: string | null;
  isActive: boolean;
  syncInterval: number;
  /** DIR-HYPER-RESILIENCE-002 (ارتقای ۶) — کانکتور قابل‌تعویض */
  connectorType?: string | null;
  healthCheckEndpoint?: string | null;
  /** mirror_first | live_first | hybrid */
  fallbackPolicy?: string | null;
  /** P0 | P1 | P2 — ترتیب اجرای حلقه */
  priorityLane?: string | null;
  /** DIR-TRUST-CHARTER-001 (اقدام ۲) — تاریخ سهامدار شدن صاحب دپارتمان */
  shareholderSince?: Date | null;
  /** DIR-TRUST-CHARTER-001 (اقدام ۲) — تاریخ عضویت در شورای متخصصین */
  councilMemberSince?: Date | null;
  /** DIR-TRUST-CHARTER-001 (اقدام ۲) — درصد سهام (اختیاری) */
  equityPercentage?: number | null;
  /** DIR-TRUST-CHARTER-001 (اقدام ۲/۶) — "owner_shareholder_council_member" = مجوز دائمی چارتر */
  authorizationStatus?: string | null;
}

/** یک گرهٔ اکوسیستم در ارکستراتور — قابل اجرا (jahat | ملک تبریز | خودکار | ملکتون) */
export interface DepartmentNode {
  /** کلید tenant (عین tenants.ts) یا کد رجیستری برای گرهٔ خودکار */
  key: string;
  kind: "jahat" | "tabriz" | "auto" | "melketun" | "ashyaneh";
  fa: string;
  /** هدف مرورگی Playwright — تزریق سشن مادر با همان مکانیزم واحد */
  headlessTarget: HeadlessTarget;
  /** دپارتمان جهات (برای هستهٔ کشف) — فقط kind=jahat/auto */
  dept?: JahatDepartment;
}

/** بذر کانونی رجیستری — پنج گرهٔ شناخته‌شدهٔ اکوسیستم (idempotent)
 * DIR-MKT-EXPAND-002 · گام سوم — ملکتون (MKT): CRM اختصاصی Vtiger (melketun.app)؛
 * connectorType=vtiger-inertia (غیر جهات — موتور mkt-connector). */
const REGISTRY_SEED: ReadonlyArray<DepartmentRegistryRow> = [
  { code: "MTB", name: "MTB", baseUrl: "https://arm.melketabriz.ir", isActive: true, syncInterval: 360 },
  { code: "KSH", name: "KSH", baseUrl: "https://kalanshahr.com", isActive: true, syncInterval: 360 },
  { code: "RLM", name: "RLM", baseUrl: "https://royalmelk.com", isActive: true, syncInterval: 360 },
  { code: "AZM", name: "AZM", baseUrl: "https://azarmelk.com", isActive: true, syncInterval: 360 },
  {
    code: "MKT",
    name: "MKT",
    baseUrl: "https://melketun.app",
    publicSite: "https://melketun.com",
    authMethod: "username_password",
    isActive: true,
    syncInterval: 360,
    connectorType: "vtiger-inertia",
  },
  {
    // DIR-ASH-SENSITIVE-EXTRACT-001 — گرهٔ آشیانه (ASH): سایت ASP.NET Core MVC؛
    // موتور مستقل ashyaneh-connector (دارشبورد مالک/متقاضی) — نه جهات
    code: "ASH",
    name: "ASH",
    baseUrl: "https://ashyaneh.co",
    publicSite: "https://ashyaneh.co",
    authMethod: "phone_password",
    isActive: true,
    syncInterval: 360,
    connectorType: "ashyaneh-mvc",
  },
];

/** DIR-TRUST-CHARTER-001 (اقدام ۲) — سطرهای مالکیتی/شورایی چارتر برای هر کد seed:
 * شش دپارتمان سهامدار و عضو شورای متخصصین (تاریخ اعتبار چارتر ۱۴۰۵/۱۰/۱۱).
 * ensureRegistrySeeded فقط رکورد تازه می‌سازد — ویرایش مالک محترم است (update: {}). */
const CHARTER_SEED_FIELDS = {
  authorizationStatus: "owner_shareholder_council_member" as const,
  shareholderSince: new Date("2027-01-01T00:00:00.000Z"),
  councilMemberSince: new Date("2027-01-01T00:00:00.000Z"),
} as const;
const CHARTER_SEED_CODES = new Set(["MTB", "KSH", "RLM", "AZM", "ASH", "MKT"]);

/**
 * بذر خودکار رجیستری (سبک): رکوردهای کانونیِ فاقد ساخته می‌شوند (حتی وقتی جدول
 * رکوردهای دیگر دارد — گرهٔ کانونی جدید مثل MKT در محیط‌های موجود خودکار اضافه
 * می‌شود)؛ ویرایش‌های مالک (isActive/syncInterval/baseUrl) هرگز بازنویسی نمی‌شوند.
 */
export async function ensureRegistrySeeded(dbParam: PrismaClient | null): Promise<boolean> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    for (const row of REGISTRY_SEED) {
      await db.departmentRegistry.upsert({
        where: { code: row.code },
        create: {
          code: row.code, name: row.name, baseUrl: row.baseUrl, isActive: row.isActive, syncInterval: row.syncInterval,
          ...(row.connectorType ? { connectorType: row.connectorType } : {}),
          ...(row.publicSite ? { publicSite: row.publicSite } : {}),
          ...(row.authMethod ? { authMethod: row.authMethod } : {}),
          // DIR-TRUST-CHARTER-001 (اقدام ۲) — دانهٔ چارتر برای گره‌های سهامدار/شورایی
          ...(CHARTER_SEED_CODES.has(row.code) ? CHARTER_SEED_FIELDS : {}),
        },
        update: {}, // رکورد موجود = ویرایش مالک محترم است
      });
    }
    return true;
  } catch {
    // جدول در دسترس نیست — چرخه با گره‌های ثابت ادامه می‌دهد (قانون ۱۸)
    return false;
  }
}

/** خواندن دپارتمان‌های فعال رجیستری — عین فرمان حکم (findMany isActive:true)
 *  DIR-HYPER-RESILIENCE-002 (ارتقای ۶): لاین اولویت ترتیب اجرا را تعیین می‌کند
 *  (P0 حیاتی → P1 عادی → P2 پس‌زمینه)؛ فیلدهای کانکتور هم منتقل می‌شوند. */
export async function readActiveDepartments(dbParam: PrismaClient | null): Promise<DepartmentRegistryRow[]> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const LANE_ORDER: Record<string, number> = { P0: 0, P1: 1, P2: 2 };
  try {
    const rows = await db.departmentRegistry.findMany({ where: { isActive: true } });
    return rows
      .filter((r) => typeof r.code === "string" && r.code.trim() !== "")
      .map((r) => ({
        code: r.code,
        name: r.name,
        baseUrl: r.baseUrl,
        isActive: r.isActive,
        syncInterval: Number.isFinite(r.syncInterval) && r.syncInterval >= 5 ? r.syncInterval : 360,
        connectorType: r.connectorType ?? "auto",
        healthCheckEndpoint: r.healthCheckEndpoint ?? null,
        fallbackPolicy: r.fallbackPolicy ?? "hybrid",
        priorityLane: r.priorityLane ?? "P1",
        // DIR-TRUST-CHARTER-001 (اقدام ۲) — فیلدهای مالکیتی/شورایی
        shareholderSince: r.shareholderSince ?? null,
        councilMemberSince: r.councilMemberSince ?? null,
        equityPercentage: typeof r.equityPercentage === "number" && Number.isFinite(r.equityPercentage) ? r.equityPercentage : null,
        authorizationStatus: r.authorizationStatus ?? null,
      }))
      .sort((a, b) => (LANE_ORDER[a.priorityLane ?? "P1"] ?? 1) - (LANE_ORDER[b.priorityLane ?? "P1"] ?? 1));
  } catch {
    // fall-back صادقانه: رجیستری در دسترس نیست → گره‌های شناخته‌شدهٔ ثابت
    return REGISTRY_SEED.filter((r) => r.isActive);
  }
}

/** کلید tenant از کد رجیستری (MTB/KSH/RLM/AZM) — یا null */
function tenantKeyFromCode(code: string): string | null {
  return tenantFaToKey(code); // رجیستری اختصارها را همان tenant keys نگه می‌دارد
}

/** ساختن دپارتمان خانوادهٔ جهات از رکورد رجیستری (گرهٔ خودکار — صفر هاردکد) */
function autoJahatDepartment(row: DepartmentRegistryRow): JahatDepartment {
  let website = row.baseUrl.trim().replace(/\/$/, "");
  if (!/^https?:\/\//i.test(website)) website = `https://${website}`;
  const host = new URL(website).host;
  const key = row.code.trim().toLowerCase();
  return {
    key: key as JahatDepartment["key"],
    fa: row.name.trim() !== "" ? row.name.trim() : row.code,
    apiBase: `https://api.${host}`,
    website,
    dialect: "v2-public",
    codePrefix: `${row.code.toUpperCase()}-`,
    bucket: `${key}-bucket`,
  };
}

/**
 * نگاشت رکورد رجیستری → گرهٔ قابل اجرا (Auto-Registration):
 * کدهای شناخته‌شده (MTB/KSH/RLM/AZM) به گره‌های کانونی می‌روند؛ کد جدید به
 * گرهٔ خانوادهٔ جهات از خودِ رکورد (baseUrl) — هدف مرورگی از همان ساخته می‌شود.
 */
export function resolveDepartmentNode(row: DepartmentRegistryRow): DepartmentNode | null {
  const key = tenantKeyFromCode(row.code);
  if (key === "tabriz") {
    // دستور اول — گرهٔ ملک تبریز با معماری سشن مادر
    return {
      key: TABRIZ_NODE_KEY,
      kind: "tabriz",
      fa: row.name.trim() !== "" ? row.name.trim() : TENANT_FA_FULL.tabriz,
      headlessTarget: MTB_HEADLESS_TARGET,
    };
  }
  // DIR-MKT-EXPAND-002 · گام سوم — گرهٔ ملکتون (MKT): CRM اختصاصی Vtiger —
  // موتور مستقل (mkt-connector) — نه جهات؛ مرورگر لازم ندارد (REST/Inertia کافی است)
  // headlessTarget صرفاً سازگاری ساختاری است (مصرف نمی‌شود).
  if (key === "melketun" || row.code.toUpperCase() === "MKT") {
    return {
      key: "melketun",
      kind: "melketun",
      fa: row.name.trim() !== "" ? row.name.trim() : TENANT_FA_FULL.melketun,
      headlessTarget: { key: "melketun", fa: "MKT", website: "https://melketun.com", panelPaths: [], ownerPatterns: [], requestPatterns: [] },
    };
  }
  // DIR-ASH-SENSITIVE-EXTRACT-001 — گرهٔ آشیانه (ASH): موتور مستقل داشبورد
  // (ورود موبایل+رمز → M1 مالک/آدرس + M2 متقاضی) — نه جهات؛ مرورگر لازم ندارد.
  if (key === "ashyaneh" || row.code.toUpperCase() === "ASH") {
    return {
      key: "ashyaneh",
      kind: "ashyaneh",
      fa: row.name.trim() !== "" ? row.name.trim() : "آشیانه",
      headlessTarget: { key: "ashyaneh", fa: "ASH", website: "https://ashyaneh.co", panelPaths: [], ownerPatterns: [], requestPatterns: [] },
    };
  }
  const jahatDept = key ? getJahatDepartment(key) : null;
  if (jahatDept) {
    return { key: jahatDept.key, kind: "jahat", fa: jahatDept.fa, headlessTarget: jahatHeadlessTarget(jahatDept), dept: jahatDept };
  }
  if (key) return null; // tenant شناخته‌شده اما بدون موتور (نباید رخ دهد)
  // کد جدید — گرهٔ خودکار خانوادهٔ جهات (Future-Proofing عین حکم)
  const dept = autoJahatDepartment(row);
  return { key: dept.key, kind: "auto", fa: dept.fa, headlessTarget: jahatHeadlessTarget(dept), dept };
}

/** آیا گره موقل است؟ (آخرین اجرا + syncInterval دقیقه ≤ اکنون) */
export async function isDepartmentDue(
  dbParam: PrismaClient | null,
  nodeKey: string,
  syncIntervalMinutes: number,
): Promise<boolean> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    const jobs = new JobStateService(db);
    const st = await jobs.get(discoveryJobId(nodeKey)).catch(() => null);
    if (!st?.updatedAt) return true; // هرگز اجرا نشده — موقل
    const elapsed = Date.now() - new Date(st.updatedAt).getTime();
    return elapsed >= syncIntervalMinutes * 60_000;
  } catch {
    return true; // وضعیت ناخوانا — موقل (صادقانه محافظتی)
  }
}

/** یک مرحلهٔ چرخه در خروجی — وضعیت هر گره (اجرا/پرش/ناشناخته) */
export interface DepartmentCycleStage extends DiscoveryStageStats {
  department: string;
  fa: string;
  /** اجرا شد؟ (false = موقل نبود یا گره ناشناخته) */
  ran: boolean;
  skipped?: "not_due";
}

/**
 * حلقهٔ دینامیک ارکستراتور — عین بند ۲ حکم:
 * «const activeDepartments = await db.departmentRegistry.findMany({ where: { isActive: true } })»
 * سپس برای هر دپارتمان فعالِ موقل، چرخهٔ کشف و تزریق سشن اجرا می‌شود.
 * شکست/بی‌اعتبارنامهٔ یک گره بقیه را نمی‌شکند (قانون ۱۸).
 * opts.runnerOverride فقط برای گارد تست — موتور واقعی همان چرخهٔ کشف است.
 */
export async function runDepartmentsDiscoveryCycle(
  dbParam: PrismaClient | null,
  opts: {
    source?: "auto" | "manual" | "cycle";
    force?: boolean;
    /** گارد تست — جایگزین اجرای موتور (شب/moc شبکه)؛ تولید untouched */
    runnerOverride?: (node: DepartmentNode) => Promise<DiscoveryStageStats & { ran: boolean }>;
  } = {},
): Promise<DepartmentCycleStage[]> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const source = opts.source ?? "cycle";
  const force = opts.force ?? false;
  await ensureRegistrySeeded(db);
  const activeDepartments = await readActiveDepartments(db);
  const out: DepartmentCycleStage[] = [];
  for (const row of activeDepartments) {
    // DIR-HYPER-RESILIENCE-002 (ارتقای ۶) — قانون حذف/تعلیق دپارتمان:
    // connectorType=archive_only → گره از چرخهٔ زنده خارج؛ دادهٔ تاریخی برای همیشه
    // از آینه و آرشیو سرو می‌شود (تداوم بی‌وقفه — صفر UI، صفر حذف داده).
    if (row.connectorType === "archive_only") {
      out.push({
        department: row.code.toLowerCase(), fa: row.name, ran: false, skipped: "not_due" as const,
        state: "no_data",
        detail: "archive_only — دپارتمان از چرخهٔ زنده خارج است؛ دادهٔ تاریکی از آینهٔ محلی سرو می‌شود (DIR-HYPER-RESILIENCE-002 ارتقای ۶)",
        endpoint: null,
        ownerPatched: 0, ownerCandidates: 0, requestWritten: 0, requestCandidates: 0, durationMs: 0,
      });
      continue;
    }
    const node = resolveDepartmentNode(row);
    if (!node) {
      out.push({
        department: row.code, fa: row.name, ran: false, state: "endpoint_not_found",
        detail: "گرهٔ رجیستری شناخته نشد — کد دپارتمان با هیچ موتوری نگاشت نشد", endpoint: null,
        ownerPatched: 0, ownerCandidates: 0, requestWritten: 0, requestCandidates: 0, durationMs: 0,
      });
      continue;
    }
    if (!force && !(await isDepartmentDue(db, node.key, row.syncInterval))) {
      out.push({
        department: node.key, fa: node.fa, ran: false, skipped: "not_due", state: "no_data",
        detail: `موقل نیست — فاصلهٔ سینک اختصاصی ${row.syncInterval} دقیقه هنوز پر نشده`, endpoint: null,
        ownerPatched: 0, ownerCandidates: 0, requestWritten: 0, requestCandidates: 0, durationMs: 0,
      });
      continue;
    }
    // DIR-HYPER-RESILIENCE-002 (ارتقای ۱) — زنجیرهٔ ایزولهٔ هر گره:
    // فيوز + تایم‌اوت اختصاصی + try/catch مستقل — شکست/حذف یک گره هرگز
    // حلقهٔ مرکزی را متوقف نمی‌کند؛ شکست صادقانه در SyncDLQ صف می‌شود.
    const runNode = async (): Promise<DiscoveryStageStats & { ran: boolean }> =>
      node.kind === "tabriz"
        ? await runTabrizDiscovery(db, { source })
        : node.kind === "melketun"
          ? await runMelketunNode(db, source)
          : node.kind === "ashyaneh"
            ? await runAshyanehNode(db, source)
            : node.dept && node.kind === "auto"
            ? await runJahatDiscoveryForDept(db, node.dept, { source })
            : await runJahatOwnerDiscovery(db, node.key, { source });
    if (opts.runnerOverride) {
      const stage = await opts.runnerOverride(node);
      out.push({ ...stage, department: node.key, fa: node.fa });
      continue;
    }
    const bulk = await runWithBulkhead(db, node.key, runNode, { timeoutMs: 10 * 60_000 });
    if (bulk.skipped) {
      // فيوز باز — skip خاموش؛ آینه سرو می‌کند (صفر Cascade Failure)
      out.push({
        department: node.key, fa: node.fa, ran: false, skipped: "not_due", state: "no_data",
        detail: `CIRCUIT_OPEN — ${bulk.error ?? "فيوز باز"}؛ گره از چرخهٔ زنده خارج تا بازگشایی خودکار`, endpoint: null,
        ownerPatched: 0, ownerCandidates: 0, requestWritten: 0, requestCandidates: 0,
        durationMs: bulk.durationMs,
      });
      continue;
    }
    if (bulk.ok && bulk.data) {
      // DIR-GOLDEN-DISCOVERIES-2026-12-26 (شاهکار مالک) — مراحل طلایی شبکهٔ تطبیق CRM
      // برای دپارتمان‌های جهات v2: مالک M1 + متقاضی M2 از مسیر getRelatedEstates/
      // getRelatedCustomers/clientEstateRequest/get (کشف طلایی — بدون نقش مشاور).
      // هر مرحله قفل/بودجه/checkpoint خود را دارد؛ شکست هرگز چرخه را نمی‌شکند (۱۸).
      let goldenNote = "";
      if (node.kind === "jahat" && node.dept && node.dept.dialect === "v2-public") {
        try {
          const { runGoldenEstateOwnerExtraction, runGoldenRequestPoolExtraction } = await import("./golden-extractor");
          const gOwner = await runGoldenEstateOwnerExtraction(db, node.key, { source });
          const gReq = await runGoldenRequestPoolExtraction(db, node.key, { source });
          if (gOwner.ran || gReq.ran) {
            goldenNote = ` · طلایی: مالک ${gOwner.withOwnerMobile}/${gOwner.targets} · متقاضی ${gReq.applicantsNamed}نام/${gReq.applicantsMobile}موبایل (${gReq.requestsDiscovered} کشف)`;
          }
        } catch {
          /* مراحل طلایی خاموش شکست خوردند — دادهٔ اصلی چرخه سالم است (قانون ۱۸) */
        }
      }
      // DIR-M2-APPLICANT-100-20261226 (شاهکار متقاضی M2) — مراحل تکمیل ستون متقاضی:
      //   · MKT: استخراج نام از عنوان → جستجوی دفترچهٔ تماس CRM → حل‌گر بین‌دپارتمانی
      //   · KSH/RLM (v2): پیوند UUID متقاضی↔مالک شبکهٔ تطبیق → حل‌گر بین‌دپارتمانی
      //   · AZM (v1): حل‌گر بین‌دپارتمانی
      // DIR-MKT-GOLDEN100-20261226 (شاهکار MKT — مالک M1 + متقاضی M2):
      //   · گام اول: خزش طلایی آگهی‌های سایت عمومی (طبقه‌بندی مشاور↔مالک مستقیم
      //     با گارد ناشر پرآگهی/هم‌نشر CRM) + پاک‌سازی موبایل فایلر از ستون مالک
      //   · گام دوم: سینک درخواست‌های عمومی سایت (موبایل واقعی متقاضی)
      //     + حل‌گر نام→موبایل شاخص مالکان MKT
      // هر مرحله قفل/بودجه/checkpoint/تازگی خود را دارد؛ شکست هرگز چرخه را نمی‌شکند (۱۸).
      let applicantNote = "";
      let goldenMktNote = "";
      try {
        if (node.kind === "melketun") {
          const {
            runMktSiteAdvertsGoldenCrawl,
            runMktOwnerDecontamination,
            runMktSiteRequestsGoldenSync,
            runMktOwnerIndexResolver,
            runMktApplicantDecontamination,
          } = await import("../melketun/mkt-owner-golden");
          const g1 = await runMktSiteAdvertsGoldenCrawl(db, { source: "cycle" });
          const g2 = await runMktOwnerDecontamination(db, { source: "cycle" });
          const g3 = await runMktSiteRequestsGoldenSync(db, { source: "cycle" });
          const g4 = await runMktOwnerIndexResolver(db, { source: "cycle" });
          // DIR-ASH-GOLDEN100-20261227 (گام صفر مالک) — کنترل سوگیری ستون متقاضی M2:
          // نام/موبایل کارشناس و نام حساب آژانسی هرگز متقاضی نمی‌ماند (رکوردهای تاریخی هم)
          const g5 = await runMktApplicantDecontamination(db, { source: "cycle" });
          if (g1.ran || g2.ran || g3.ran || g4.ran || g5.ran) {
            goldenMktNote = ` · طلایی MKT: آگهی سایت ${g1.adsSeen}(${g1.ownersDirect} مالک مستقیم · ${g1.realtorFilled} کارشناس) · پاک‌سازی ${g2.purged} · درخواست سایت ${g3.mobilesReal}موبایل · شاخص مالکان ${g4.resolved}حل · پاک‌سازی متقاضی ${g5.purgedNames}نام/${g5.purgedMobiles}موبایل`;
          }
        }
      } catch {
        /* مراحل طلایی MKT خاموش شکست خوردند — چرخه سالم است (قانون ۱۸) */
      }
      try {
        if (node.kind === "melketun") {
          const { runMktTitleNameExtraction, runMktContactsSearchCompletion } = await import("../melketun/mkt-applicant-resolver");
          const { resolveApplicantPhonesViaXdb } = await import("../applicant-resolver");
          // DIR-MKT-KSH-GOLDEN200-20261227 (اولاً · شاهکار MKT) — پیوند طلایی
          // امضای ملک ستون مالک M1 ملکتون: نخست گام صفر ماژول (بازیابی منطقه/متراژ
          // از عنوان و نشانی) سپس پیوند با مالکان اثبات‌شدهٔ شش دپارتمان.
          const { runMktOwnerGoldenJoin } = await import("../melketun/mkt-owner-golden-join");
          const mj = await runMktOwnerGoldenJoin(db, { source: "cycle" });
          if (mj.ran) {
            goldenMktNote += ` · پیوند طلایی MKT: ${mj.uniqueJoined} مالک (${mj.ownerNamed} نام/${mj.ownerMobiled} موبایل · بازیابی عنوان ${mj.areaRecovered} منطقه)`;
          }
          const t = await runMktTitleNameExtraction(db, { sourceRun: `cycle-mkt-title-${Date.now()}` });
          const c = await runMktContactsSearchCompletion(db, { source: "cycle" });
          const x = await resolveApplicantPhonesViaXdb(db, "melketun", { sourceRun: `cycle-xdb-mkt-${Date.now()}` });
          // DIR-MKT-KSH-GOLDEN200-20261227 (ثانیاً · شاهکار KSH و MKT) — مثلث‌بندی
          // جغرافیایی متقاضی M2 (نام × منطقهٔ هدف × ردپای مالکیت) — پس از پیوند
          // مالک اجرا می‌شود تا ردپای مالکان تازه در شاخص باشد.
          const { runApplicantAreaTriangulation } = await import("../applicant-area-triangulation");
          const tr = await runApplicantAreaTriangulation(db, "melketun", { sourceRun: `cycle-tri-mkt-${Date.now()}` });
          applicantNote = ` · متقاضی: عنوان ${t.named} · دفترچهٔ CRM ${c.mobilePatched} · بین‌دپارتمانی ${x.resolved}` +
            (tr.ran && (tr.triangulated > 0 || tr.footprintUnique > 0) ? ` · مثلث‌بندی ${tr.triangulated + tr.footprintUnique}` : "");
        } else if (node.kind === "ashyaneh") {
          // DIR-ASH-GOLDEN100-20261227 (گام دوم مالک — شاهکار ASH):
          //   ۱) پیوند طلایی امضای ملک — مالک M1 از هم‌امضاها و مالکان اثبات‌شدهٔ
          //      دیگر دپارتمان‌های اکوسیستم (بدون هیچ پیش‌شرطی از مالک)
          //   ۲) حل‌گر بین‌دپارتمانی متقاضی M2 — به‌محض ثبت نخستین رکورد M2 از
          //      داشبورد (خودکار پس از اتصال حساب)، موبایل یکتای اکوسیستم وصله می‌شود
          const { runAshOwnerGoldenJoin } = await import("../ashyaneh/ash-owner-join");
          const { resolveApplicantPhonesViaXdb } = await import("../applicant-resolver");
          const j = await runAshOwnerGoldenJoin(db, { source: "cycle" });
          const x = await resolveApplicantPhonesViaXdb(db, "ashyaneh", { sourceRun: `cycle-xdb-ash-${Date.now()}` });
          applicantNote = ` · طلایی ASH: پیوند مالک ${j.uniqueJoined} (${j.ownerNamed} نام / ${j.ownerMobiled} موبایل) · متقاضی بین‌دپارتمانی ${x.resolved}`;
        } else if (node.kind === "jahat" && node.dept) {
          const { resolveApplicantPhonesViaXdb } = await import("../applicant-resolver");
          if (node.dept.dialect === "v2-public") {
            // DIR-KSH-APPLICANT-GOLDEN-002 (شاهکار طلایی متقاضی KSH/RLM · ۲۰۲۶-۱۲-۳۰)
            // متقاضی‌یاب عمیق — نخستین حلقه: جزئیات تک‌تک درخواست‌های بی‌موبایل
            // (clientEstateRequest/get → userId + user + مناطق هدف) + پیوند مالکان
            // (نقشهٔ سراسری uuid-join + املاک مرتبط). خروجی‌اش دفترچهٔ نام/موبایل تازه
            // می‌سازد که حل‌گرهای پایین‌دست (پیوند UUID · بین‌دپارتمانی · مثلث‌بندی)
            // همان چرخه از آن تغذیه می‌شوند.
            const { runGoldenApplicantDeepResolve } = await import("./applicant-deep-resolve");
            const deep = await runGoldenApplicantDeepResolve(db, node.key, { source });
            if (deep.ran) {
              applicantNote = ` · متقاضی‌یاب عمیق: ${deep.directMobile} مستقیم + ${deep.ownerJoined} پیوند مالک${deep.areasFilled > 0 ? ` + ${deep.areasFilled} منطقه` : ""}`;
            }
            const { runGoldenApplicantUuidJoin } = await import("./applicant-uuid-join");
            const j = await runGoldenApplicantUuidJoin(db, node.key, { source });
            if (j.ran) applicantNote += ` · پیوند UUID ${j.mobilePatched} موبایل (${j.ownersIndexed} مالک uuid-دار)`;
          }
          const x = await resolveApplicantPhonesViaXdb(db, node.key, { sourceRun: `cycle-xdb-${node.key}-${Date.now()}` });
          if (x.ran && x.resolved > 0) applicantNote += ` · بین‌دپارتمانی ${x.resolved}`;
          // DIR-MKT-KSH-GOLDEN200-20261227 (ثانیاً · شاهکار KSH) — مثلث‌بندی
          // جغرافیایی متقاضی M2 کلانشهر: نام × منطقهٔ هدف درخواست × ردپای مالکیت.
          if (node.dept.dialect === "v2-public") {
            const { runApplicantAreaTriangulation } = await import("../applicant-area-triangulation");
            const tr = await runApplicantAreaTriangulation(db, node.key, { sourceRun: `cycle-tri-${node.key}-${Date.now()}` });
            if (tr.ran && (tr.triangulated > 0 || tr.footprintUnique > 0)) {
              applicantNote += ` · مثلث‌بندی ${tr.triangulated + tr.footprintUnique}`;
            }
          }
        }
      } catch {
        /* مراحل متقاضی خاموش شکست خوردند — دادهٔ اصلی چرخه سالم است (قانون ۱۸) */
      }
      const stage = bulk.data as { detail?: string };
      if (goldenNote && typeof stage.detail === "string") stage.detail = `${stage.detail}${goldenNote}`;
      if (applicantNote && typeof stage.detail === "string") stage.detail = `${stage.detail}${applicantNote}`;
      if (goldenMktNote && typeof stage.detail === "string") stage.detail = `${stage.detail}${goldenMktNote}`;
      out.push({ ...bulk.data, department: node.key, fa: node.fa });
      continue;
    }
    // شکست ایزوله — شاهد صادقانه + صف نامهٔ مرده؛ حلقه ادامه دارد
    await enqueueDLQ(db, {
      department: node.key,
      entityType: "session",
      operation: "discovery",
      reason: bulk.error ?? "unknown",
      batchKey: `disc-${node.key}`,
    });
    out.push({
      department: node.key, fa: node.fa, ran: false, state: "no_data",
      detail: `شکست ایزوله (زنجیرهٔ مستقل) — ${bulk.error ?? "ناشناخته"}؛ در SyncDLQ صف شد تا sync-reconciler بازپخش کند`, endpoint: null,
      ownerPatched: 0, ownerCandidates: 0, requestWritten: 0, requestCandidates: 0,
      durationMs: bulk.durationMs,
    });
  }

  // DIR-step2-GOLDEN300 (شاهکار گام دوم) — گراف تماس طلایی: یک‌بار در هر چرخه،
  // پس از همهٔ گره‌ها (تا جفت‌های تازهٔ پیوندهای طلایی هم در گراف باشند).
  // حل‌گر دوسویهٔ نام↔موبایل اکوسیستم برای چهار گلوگاه M1/M2 (قفل/تازگی/گارد
  // سوگیری/قانون ۴+۱۶+۱۸+۲۰ — شکست هرگز چرخه را نمی‌شکند).
  try {
    const { runGoldenContactGraph } = await import("../golden-contact-graph");
    const g = await runGoldenContactGraph(db, { source });
    if (g.ran && g.state === "ok") {
      const total =
        g.m1NameToMobile.resolved + g.m1MobileToName.resolved +
        g.m2NameToMobile.resolved + g.m2MobileToName.resolved;
      if (total > 0) {
        for (const stage of out) {
          if (typeof stage.detail === "string") {
            stage.detail = `${stage.detail} · گراف تماس ${total}`;
            break; // فقط نخستین مرحله برچسب می‌گیرد (پرهیز از تکرار)
          }
        }
      }
    }
  } catch {
    /* گراف تماس خاموش شکست خورد — چرخه سالم است (قانون ۱۸) */
  }
  return out;
}
