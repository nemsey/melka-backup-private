/**
 * session-renewal.ts — چرخهٔ خودکار تمدید نشست (Auto-Renewal Lifecycle)
 * DIR-ETERNAL-RESILIENCE-PROTOCOL (فاز ۲ · حکم شورا — The High Availability Protocol)
 * ---------------------------------------------------------------------------
 * «یک مکانیزم زمان‌بندی (Scheduler) درون Worker ملکا پیاده‌سازی کن (مثلاً هر
 *   ۴ ساعت یک‌بار). این مکانیزم موظف است با استفاده از توکن تمدید (Refresh
 *   Token) که در خزانه ذخیره شده، به صورت کاملاً خودکار و در پس‌زمینه، یک
 *   درخواست به سرویس تمدید نشست (Refresh Endpoint) مبدا ارسال کند. این کار
 *   باعث می‌شود سشن ارتباطی ملکا با سرویس‌های مبدا همیشه تازه و فعال بماند
 *   و فرآیند سینک داده‌ها هرگز متوقف نشود.»
 *
 * چرخهٔ تمدید هر گره (رجیستری دینامیک — عین ارکستراتور DIR-ECOSYSTEM-FINAL):
 *   · MTB (گرهٔ ملک تبریز): درخواست تمدید به سرویس تمدید مبدأ (refreshToken
 *     زنجیرهٔ «اتصال ماندگار» خزانه) → توکن تازه → شفاءٔ خزانهٔ master →
 *     باز-بوت‌استرپ سشن مادر در خزانهٔ DepartmentSession (سشن همیشه تازه).
 *   · KSH/RLM/AZM و دپارتمان‌های آینده — DIR-TOKEN-EXTRACT-001 (کشف زندهٔ
 *     ۱۴۰۵/۰۹/۲۵ از باندل پنل‌ها): نخست زنجیرهٔ تمدید رسمی REST
 *     (POST {خاستگاه}{auth.refresh} با بدنهٔ {refresh_token} → زوج تازه —
 *     شاهد زنده: ۲۰۱ «توکن جدید با موفقیت ایجاد شد»)؛ اگر سشن refreshToken
 *     نداشت، تزریق سشن مادر به مرورگر + چرخش کوکی/توکن (مسیر پیشین).
 *   · بدون سشن/اعتبارنامه = honest-renewal: ردیف «auth_required» صادقانه —
 *     هیچ سشن جعلی ساخته نمی‌شود (قانون ۱۶) و چرخهٔ بعدی دوباره می‌آید.
 *   · DIR-TOKEN-EXTRACT-001 — قانون عدم‌پاک‌سازی مخرب: حدس هیوریستی مرورگر
 *     هرگز خزانه را پاک نمی‌کند (شاهد زنده: دو سشن معتبر با یک قضاوت اشتباه
 *     پاک شدند و از فریم‌های DB بازیابی شدند). پاک‌سازی فقط با ردِّ صریح REST.
 *
 * صداقت و خاموشی (عین حکم): بی‌صدا در پس‌زمینه — صفر تغییر رابط کاربری؛
 * شکست هر گره بقیه را نمی‌شکند (قانون ۱۸)؛ نتیجهٔ هر گره در SyncJobState
 * «session-renewal» ثبت می‌شود (حقیقت وضعیت برای گزارش، نه UI).
 */

import type { PrismaClient } from "@prisma/client";
import { db as defaultDb } from "@/lib/db";
import { JobStateService } from "@/lib/melk-api/job-state";
import { ensureRegistrySeeded, readActiveDepartments, resolveDepartmentNode } from "./orchestrator";
import { refreshArmTokenFromVault, bootstrapTabrizMotherSession, TABRIZ_NODE_KEY } from "./tabriz-node";
// DIR-TOKEN-EXTRACT-001 — clearMotherSession حذف شد: قانون عدم‌پاک‌سازی مخرب (حدس مرورگر هرگز خزانه را پاک نمی‌کند)
import { readMotherSession, storeMotherSession } from "./session-vault";
import { jahatHeadlessWithMotherSession } from "./headless-jahat";
// DIR-HYPER-RESILIENCE-002 — فيوز + نامهٔ مرده (ایزوله‌سازی تمدید هر گره)
import { runWithBulkhead } from "./circuit-breaker";
import { enqueueDLQ } from "./dlq";

/** شناسهٔ SyncJobState چرخهٔ تمدید (حقیقت وضعیت — بدون UI) */
export const SESSION_RENEWAL_JOB_ID = "session-renewal";

/** وضعیت تمدید هر گره — صادقانه و بدون UI */
export interface SessionRenewalStage {
  department: string;
  fa: string;
  /** renewed = تمدید واقعی انجام شد · preserved = سشن موجل بود و چرخش خودکار · auth_required = بدون سشن/اعتبارنامه · failed = خطا */
  state: "renewed" | "preserved" | "auth_required" | "failed" | "skipped";
  detail: string;
  durationMs: number;
}

/** نتیجهٔ چرخهٔ تمدید — برای SyncJobState و تست‌ها */
export interface SessionRenewalResult {
  ran: boolean;
  stages: SessionRenewalStage[];
  durationMs: number;
}

/** تمدید گرهٔ ملک تبریز — درخواست زنده به سرویس تمدید مبدأ + باز-بوت‌استرپ سشن مادر */
async function renewTabrizNode(db: PrismaClient): Promise<SessionRenewalStage> {
  const t0 = Date.now();
  // ۱) درخواست تمدید با refreshToken خزانه (Refresh Endpoint مبدأ — عین فاز ۲)
  const refreshed = await refreshArmTokenFromVault(db).catch(() => null);
  if (!refreshed) {
    // زنجیرهٔ تمدید این چرخه جواب نداد — سشن موجودِ خزانه همچنان معتبر است؛
    // honest-renewal: صادقانه گزارش می‌شود و بوت‌استرپ از نشست‌های زنده می‌آید.
    const material = await bootstrapTabrizMotherSession(db).catch(() => null);
    if (material) {
      return {
        department: TABRIZ_NODE_KEY,
        fa: "ملک تبریز",
        state: "preserved",
        detail: "درخواست تمدید مبدأ پاسخ نداد؛ سشن مادر از زنجیرهٔ زندهٔ نشست‌ها/خزانه باز-بوت‌استرپ و در خزانهٔ سشن مادر تازه شد",
        durationMs: Date.now() - t0,
      };
    }
    return {
      department: TABRIZ_NODE_KEY,
      fa: "ملک تبریز",
      state: "auth_required",
      detail: "زنجیرهٔ تمدید (refreshToken) و نشست‌های زنده هر دو در دسترس نبودند — سشن مادر تبریز در انتظار ورود زندهٔ مالک (پنل ARM) است",
      durationMs: Date.now() - t0,
    };
  }
  // ۲) توکن تازه آمد — سشن مادر در خزانه با همان توکن تازه باز-بوت‌استرپ می‌شود
  const material = await bootstrapTabrizMotherSession(db).catch(() => null);
  return {
    department: TABRIZ_NODE_KEY,
    fa: "ملک تبریز",
    state: "renewed",
    detail: `تمدید موفق با سرویس تمدید مبدأ (Refresh Endpoint · refreshToken خزانه)${material ? " و باز-بوت‌استرپ سشن مادر در خزانه" : ""} — سشن ارتباطی همیشه تازه`,
    durationMs: Date.now() - t0,
  };
}

/** تمدید گرهٔ جهات/خودکار — DIR-TOKEN-EXTRACT-001:
 *  ۱) نخست زنجیرهٔ تمدید رسمی REST (refreshToken → زوج تازه → خزانه) — سریع/قابل‌اتکا؛
 *  ۲) بدون refreshToken → تزریق سشن مادر به مرورگر + چرخش به خزانه؛
 *  ۳) هیچ‌گاه با حدس مرورگر خزانه پاک نمی‌شود (قانون عدم‌پاک‌سازی مخرب). */
async function renewJahatNode(db: PrismaClient, key: string, fa: string, target: Parameters<typeof jahatHeadlessWithMotherSession>[0]): Promise<SessionRenewalStage> {
  const t0 = Date.now();
  const stored = await readMotherSession(db, key).catch(() => null);
  if (!stored) {
    return {
      department: key,
      fa,
      state: "auth_required",
      detail: "سشن مادر هنوز در خزانه ثبت نشده — از بخش «توکن سامانه‌ها» با «موبایل + کد پیامکی» متصل شوید (هر سه توکن شامل زنجیرهٔ تمدید ذخیره می‌شود)",
      durationMs: Date.now() - t0,
    };
  }
  // ── ۱) زنجیرهٔ تمدید رسمی REST — نخستین و سریع‌ترین مسیر (شاهد زنده: ۲۰۱) ──
  const { refreshVaultSessionTokens } = await import("./owner-discovery");
  const refreshedRest = await refreshVaultSessionTokens(db, key).catch(() => null);
  if (refreshedRest) {
    return {
      department: key,
      fa,
      state: "renewed",
      detail: `زنجیرهٔ تمدید رسمی REST چرخش کرد (${fa}: refreshToken خزانه → توکن تازه؛ افق ${new Date(refreshedRest.expiresAt).toISOString().slice(0, 10)}) — سشن همیشه تازه`,
      durationMs: Date.now() - t0,
    };
  }
  // ── ۲) مسیر مرورگری (سشن‌های بدون refreshToken) — غیرمخرب ──
  try {
    // تزریق سشن خزانه به Context مرورگر — صفر تایپ رمز (عین معماری مادر)
    const browse = await jahatHeadlessWithMotherSession(target, stored);
    if (browse.ok) {
      // سشن تازه (چرخش کوکی/توکن/کلیدهای پایدار) به خزانه بازمی‌گردد — تمدید واقعی
      await storeMotherSession(db, key, browse.refreshed).catch(() => undefined);
      return {
        department: key,
        fa,
        state: "renewed",
        detail: `سشن مادر با تزریق Context چرخش کرد (کوکی/توکن تازه به خزانه بازگشت)${browse.persistentKeys.length > 0 ? ` · ${browse.persistentKeys.length} کلید پایدار شکار شد` : ""}`,
        durationMs: Date.now() - t0,
      };
    }
    // DIR-TOKEN-EXTRACT-001 — قانون عدم‌پاک‌سازی مخرب: حدس مرورگر («ردشدگی»)
    // خزانه را پاک نمی‌کند؛ سشن موجود دست‌نخورده می‌ماند و ردِّ صریح REST/انقضای
    // واقعی در چرخهٔ کشف، حقیقت را ثبت می‌کند (وضعیت در UI «توکن سامانه‌ها»).
    return {
      department: key,
      fa,
      state: "skipped",
      detail: `سشن مادر توسط مرورگر تمدید نشد (${browse.state}) — سشن خزانه دست‌نخورده ماند (عدم‌پاک‌سازی مخرب DIR-TOKEN-EXTRACT-001)؛ چرخهٔ بعدی دوباره تلاش می‌کند (قانون ۱۸)`,
      durationMs: Date.now() - t0,
    };
  } catch (err) {
    return {
      department: key,
      fa,
      state: "failed",
      detail: `خطای تمدید سشن: ${err instanceof Error ? err.message : "ناشناخته"}`,
      durationMs: Date.now() - t0,
    };
  }
}

/**
 * چرخهٔ خودکار تمدید نشست — رجیستری‌محور (هر گرهٔ فعال رجیستری، صفر هاردکد):
 * «سشن ارتباطی ملکا با سرویس‌های مبدا همیشه تازه و فعال بماند».
 * نتیجه در SyncJobState «session-renewal» ثبت می‌شود — بی‌صدا، بدون UI.
 */
export async function runSessionRenewalCycle(dbParam: PrismaClient | null): Promise<SessionRenewalResult> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const jobs = new JobStateService(db);
  await jobs.upsert({
    jobId: SESSION_RENEWAL_JOB_ID, jobKind: "sync", status: "running",
    detail: { stage: "renew", at: new Date().toISOString() },
  }).catch(() => undefined);

  const stages: SessionRenewalStage[] = [];
  await ensureRegistrySeeded(db);
  const activeDepartments = await readActiveDepartments(db);
  for (const row of activeDepartments) {
    const node = resolveDepartmentNode(row);
    if (!node) {
      stages.push({ department: row.code, fa: row.name, state: "skipped", detail: "گرهٔ رجیستری شناخته نشد", durationMs: 0 });
      continue;
    }
    // تمدید هر گره با همان مکانیزم یگانهٔ معماری: MTB = Refresh Endpoint مبدأ؛
    // جهات‌ها = تزریق سشن مادر و چرخش خزانه (صفر تایپ رمز — عین حکم).
    // DIR-HYPER-RESILIENCE-002 (ارتقای ۱): هر تمدید در زنجیرهٔ ایزولهٔ خودش —
    // شکست/قطعی یک گره (مثل 401/403/502 تبریز) هرگز چرخهٔ تمدید سایر گره‌ها
    // را متوقف نمی‌کند؛ شکست صادقانه در SyncDLQ صف می‌شود تا reconciler بازپخش کند.
    const renewNode = async (): Promise<SessionRenewalStage> =>
      node.kind === "tabriz"
        ? await renewTabrizNode(db)
        : await renewJahatNode(db, node.key, node.fa, node.headlessTarget);
    const bulk = await runWithBulkhead(db, node.key, renewNode, { timeoutMs: 5 * 60_000 });
    if (bulk.skipped) {
      stages.push({
        department: node.key, fa: node.fa, state: "skipped",
        detail: `CIRCUIT_OPEN — تمدید این گره تا بازگشایی خودکار فيوز به تعویق افتاد (${bulk.error ?? ""})؛ سشن موجود خزانه دست‌نخورده ماند (قانون ۱۸)`,
        durationMs: bulk.durationMs,
      });
      continue;
    }
    if (bulk.ok && bulk.data) {
      stages.push(bulk.data);
      continue;
    }
    await enqueueDLQ(db, {
      department: node.key,
      entityType: "session",
      operation: "renewal",
      reason: bulk.error ?? "unknown",
      batchKey: `renew-${node.key}`,
    });
    stages.push({
      department: node.key, fa: node.fa, state: "failed",
      detail: `شکست ایزولهٔ تمدید — ${bulk.error ?? "ناشناخته"}؛ در SyncDLQ صف شد تا sync-reconciler بازپخش کند (بقیهٔ گره‌ها دست‌نخورده)`,
      durationMs: bulk.durationMs,
    });
  }

  const out: SessionRenewalResult = {
    ran: true,
    stages,
    durationMs: Date.now() - t0,
  };
  await jobs.upsert({
    jobId: SESSION_RENEWAL_JOB_ID, jobKind: "sync", status: "done",
    detail: { stage: "done", out, finishedAt: new Date().toISOString() },
  }).catch(() => undefined);
  return out;
}
