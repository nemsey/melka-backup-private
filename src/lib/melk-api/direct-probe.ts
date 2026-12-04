/**
 * DIR-DIRECT-SMART-001 (دستور مالک ۲۰۲۶-۱۲-۰۵ · اولاً/ثانیاً/ثالثاً)
 * هستهٔ پروب هوشمند «دسترسی مستقیم به سامانه‌های ملک تبریز» و داوری فایروال
 * ---------------------------------------------------------------------------
 * شناخت زمینه (اولاً — فراژرف):
 *   چهار سامانهٔ ملک تبریز (ARM/PM/GAP/عمومی) پشت فایروال جغرافیایی هستند و
 *   فقط IPهای ایران را عبور میدهند؛ سرورِ اپلیکیشن ملکا (چین — ASN علیبابا)
 *   مسدود است و از همین‌رو رلهٔ ترموکس (گوشی مالک در ایران — PN-031) مسیر
 *   اصلی بوده است. آزمون زندهٔ امروز (ثانیاً): میزبانهای عمومی (arm/pm/gap/
 *   melketabriz.com) و میزبانهای API (arus-api/pm-api/gap-api/fm-api) همگی در
 *   سطح TCP تایم‌اوت شدند؛ در حالی که api.divar.ir پاسخ داد (403 وایِ دیوار) و
 *   کنترل baidu هم 200 — یعنی «فایروال ملک تبریز فعال است»، نه قطعی سرور.
 *
 * نقش این ماژول (ثالثاً — راهکار هوشمند و فوق پیشرفته):
 *   به‌صورت زنده و خودکار میسنجد که «همین لحظه» مسیر مستقیمِ هر میزبان باز است
 *   یا بسته. تصمیم مسیریابی (proxy.ts → shouldRouteViaRelay) از همین داوری
 *   تغذیه می‌شود:
 *     · فایروال غیرفعال (میزبان پاسخ HTTP میدهد) → مسیر مستقیم «بدون واسطهٔ
 *       رلهٔ ترموکس» — بروزرسانی فهرستهای چهارگانه و ثبت فایل کاشی فایل‌یابی
 *       نیز از همین تصمیم پیروی میکنند (همه از proxyFetch می‌گذرند).
 *     · فایروال فعال (تایم‌اوت/خطای شبکه)          → رلهٔ ترموکس (عین PN-031).
 *     · نامشخص/تازهبوتشده                           → رلهٔ امن؛ نخستین سنجشِ
 *       پس‌زمینه ظرف ثانیهها داوری را تازه میکند.
 *
 * اصول طرح:
 *   · سنجش سبک: HEAD به ریشهٔ میزبان با سقف ~۶ث. هر «پاسخ HTTP» با هر وضعیتی
 *     (200/401/403/404/…) یعنی مسیر شبکهٔ مستقیم باز است؛ خطای سطح شبکه
 *     (تایم‌اوت/ECONNRESET/EHOSTUNREACH…) یعنی مسدود (drop فایروال).
 *   · هیچ درخواست زندهای برای سنجش منتظر نمی‌ماند: نتیجه با TTL ۶۰ث کش
 *     میشود؛ تازگیِ کش با سنجش پس‌زمینهٔ دوره‌ای (۶۰ث) و شاهدِ خودِ
 *     فراخوانیهای زنده (markDirectOutcome) نگه داشته میشود.
 *   · کلید اپراتوری MELK_DIRECT_PROBE: auto (پیش‌فرض) | off (همیشه رله) |
 *     force (همیشه مستقیم) — برای آزمونهای مالک.
 *   · در محیط تست (NODE_ENV=test) هرگز شبکهٔ واقعی لمس نمیشود؛ پیش‌فرض
 *     «بسته» است تا رفتار تستهای موجود (رلهٔ سراسری → رله) دست‌نخورده بماند.
 *   · ثبت مسیرها (noteRouteDecision): گزارش زندهٔ «کدام درخواست از کدام مسیر
 *     رفت» — پاسخ به دردِ قدیمی مالک: «نمیتوانم تشخیص بدهم مسیر درست کار
 *     میکند یا نه». گزارش در /api/connection/direct-probe و بخش تنظیمات
 *     (DirectRouteSection) دیده میشود.
 *
 * نکتهٔ وابستگی: فهرست میزبانها کپیِ مستقِ MELK_PROXY_ALLOWED_HOSTS در
 * proxy.ts است (کپی عمدی برای جلوگیری از چرخهٔ import ماژول)؛ اگر روزی فهرست
 * آنجا تغییر کرد، همینجا نیز عیناً باید تازه شود.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** TTL حافظهٔ داوری هر میزبان (میلی‌ثانیه) */
export const DIRECT_PROBE_TTL_MS = 60_000;
/** سقف مهلت هر سنجش (میلی‌ثانیه) — فایروالِ drop دقیقاً همین‌جا تایم‌اوت میشود */
export const DIRECT_PROBE_TIMEOUT_MS = 6_000;
/** دورهٔ سنجش خودکار پس‌زمینه (میلی‌ثانیه) */
export const DIRECT_PROBE_INTERVAL_MS = 60_000;

/** میزبانهای سنجش — عین MELK_PROXY_ALLOWED_HOSTS در proxy.ts (کپیِ بدون-چرخه) */
export const DIRECT_PROBE_HOSTS: readonly string[] = [
  "arus-api.melketabriz.ir", // ARM (آگهی/درخواست) + رابط عمومی apu
  "pm-api.melketabriz.ir", // PM (پرسنلی)
  "gap-api.melketabriz.ir", // GAP (چت)
] as const;

export type DirectProbeMode = "auto" | "off" | "force";
export type DirectVerdict = "reachable" | "unreachable" | "unknown";
export type DirectFirewallVerdict = "inactive" | "active" | "mixed" | "unknown";
export type DirectRouteKind = "direct" | "relay" | "worker" | "direct-fallback" | "relay-fallback";

export interface DirectHostState {
  host: string;
  verdict: DirectVerdict;
  httpStatus: number | null;
  latencyMs: number | null;
  /** epoch ms — آخرین سنجش/شاهد */
  checkedAt: number | null;
  error: string | null;
}

export interface DirectRouteDecision {
  at: number;
  host: string;
  route: DirectRouteKind;
}

export interface DirectRouteReport {
  mode: DirectProbeMode;
  firewall: DirectFirewallVerdict;
  hosts: DirectHostState[];
  ttlMs: number;
  intervalMs: number;
  routeCounters: Record<DirectRouteKind, number>;
  recentDecisions: DirectRouteDecision[];
}

const hostCache = new Map<string, DirectHostState>();
const inFlight = new Map<string, Promise<DirectHostState>>();
const routeLog: DirectRouteDecision[] = [];
const routeCounters: Record<DirectRouteKind, number> = {
  direct: 0,
  relay: 0,
  worker: 0,
  "direct-fallback": 0,
  "relay-fallback": 0,
};
const ROUTE_LOG_CAP = 100;
const PERSIST_PATH = join(process.cwd(), "upload", ".runtime", "direct-probe.json");

let testOverride: ((host: string) => boolean) | null = null;
let backgroundStarted = false;
let persistedLoaded = false;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

/** کلید اپراتوری: auto (پیش‌فرض) | off (همیشه رله) | force (همیشه مستقیم) */
export function directProbeMode(): DirectProbeMode {
  const v = (process.env.MELK_DIRECT_PROBE ?? "").trim().toLowerCase();
  return v === "off" || v === "force" ? v : "auto";
}

/** ONLY-tests — بازبینی مسیر بدون شبکهٔ واقعی */
export function __setDirectRouteOverrideForTests(fn: ((host: string) => boolean) | null): void {
  testOverride = fn;
}

/** ONLY-tests — بازنشانی کامل وضعیت ماژول (ایزولهٔ تستها) */
export function __resetDirectProbeForTests(): void {
  hostCache.clear();
  inFlight.clear();
  routeLog.length = 0;
  for (const k of Object.keys(routeCounters) as DirectRouteKind[]) routeCounters[k] = 0;
}

function isTestEnv(): boolean {
  return (process.env.NODE_ENV ?? "") === "test";
}

function describeError(err: unknown): string {
  const e = err as { name?: string; message?: string; cause?: { code?: string; name?: string } };
  const cause = e?.cause && typeof e.cause === "object" ? e.cause.code ?? e.cause.name ?? "" : "";
  return `${e?.name ?? "Error"}${cause ? `(${cause})` : ""}: ${String(e?.message ?? "").slice(0, 160)}`;
}

function schedulePersist(): void {
  if (isTestEnv()) return; // تستها هرگز دیسک نمی‌نویسند
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void persistNow();
  }, 3_000);
}

async function persistNow(): Promise<void> {
  try {
    const payload = {
      savedAt: Date.now(),
      hosts: Object.fromEntries([...hostCache.entries()].map(([h, s]) => [h, s])),
      routeCounters: { ...routeCounters },
    };
    await mkdir(join(process.cwd(), "upload", ".runtime"), { recursive: true });
    await writeFile(PERSIST_PATH, JSON.stringify(payload), "utf8");
  } catch {
    /* بهترین-تلاش — گزارش مسیر حیاتی نیست */
  }
}

function loadPersisted(): void {
  if (persistedLoaded || isTestEnv()) return;
  persistedLoaded = true;
  void (async () => {
    try {
      const raw = await readFile(PERSIST_PATH, "utf8");
      const parsed = JSON.parse(raw) as {
        hosts?: Record<string, DirectHostState>;
        routeCounters?: Record<string, number>;
      };
      for (const [h, s] of Object.entries(parsed.hosts ?? {})) {
        if (s && typeof s === "object") hostCache.set(h, s as DirectHostState);
      }
      if (parsed.routeCounters) {
        for (const k of Object.keys(routeCounters) as DirectRouteKind[]) {
          const v = parsed.routeCounters[k];
          if (typeof v === "number") routeCounters[k] = v;
        }
      }
    } catch {
      /* نبود/خرابی فایل = وضعیت تازه */
    }
  })();
}

/** سنجش فیزیکی یک میزبان — HEAD سبک؛ هر پاسخ HTTP = مسیر باز */
export async function probeDirectHost(host: string): Promise<DirectHostState> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DIRECT_PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(`https://${host}/`, {
      method: "HEAD",
      redirect: "manual",
      cache: "no-store",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    const state: DirectHostState = {
      host,
      verdict: "reachable",
      httpStatus: res.status,
      latencyMs: Date.now() - started,
      checkedAt: Date.now(),
      error: null,
    };
    hostCache.set(host, state);
    schedulePersist();
    return state;
  } catch (err) {
    const state: DirectHostState = {
      host,
      verdict: "unreachable",
      httpStatus: null,
      latencyMs: Date.now() - started,
      checkedAt: Date.now(),
      error: describeError(err),
    };
    hostCache.set(host, state);
    schedulePersist();
    return state;
  } finally {
    clearTimeout(timer);
  }
}

function refreshHost(host: string): Promise<DirectHostState> {
  const running = inFlight.get(host);
  if (running) return running;
  const p = probeDirectHost(host).finally(() => inFlight.delete(host));
  inFlight.set(host, p);
  return p;
}

function unknownState(host: string): DirectHostState {
  return { host, verdict: "unknown", httpStatus: null, latencyMs: null, checkedAt: null, error: null };
}

/** سنجش همهٔ میزبانها — force=true یعنی سنجش زندهٔ جدید (برای روت/API) */
export async function probeAllDirectHosts(force = true): Promise<DirectHostState[]> {
  loadPersisted();
  const hosts = [...DIRECT_PROBE_HOSTS];
  if (force) return Promise.all(hosts.map((h) => refreshHost(h)));
  return hosts.map((h) => hostCache.get(h) ?? unknownState(h));
}

/**
 * داوری مسیر مستقیم برای یک URL — منبع تغذیهٔ shouldRouteViaRelay در proxy.ts.
 * هیچ درخواست زندهای برای سنجش منتظر نمی‌ماند: نتیجه از کشِ (TTL) تازه یا
 * آخرین داوری برمی‌گردد و کش در پس‌زمینه ترمیم می‌شود.
 */
export async function isDirectRouteOpen(url: string): Promise<boolean> {
  const mode = directProbeMode();
  if (mode === "force") return true;
  if (mode === "off") return false;
  let host = "";
  try {
    host = new URL(url).host;
  } catch {
    return false;
  }
  if (testOverride) return testOverride(host);
  if (isTestEnv()) return false; // تست: هرگز شبکهٔ واقعی — پیش‌فرض «بسته» (رلهٔ امن)
  loadPersisted();
  startDirectProbeBackground();
  const cur = hostCache.get(host);
  if (cur?.checkedAt && Date.now() - cur.checkedAt < DIRECT_PROBE_TTL_MS) {
    return cur.verdict === "reachable";
  }
  void refreshHost(host).catch(() => undefined); // ترمیم پس‌زمینهٔ غیرمسدودکننده
  return cur ? cur.verdict === "reachable" : false; // ناشناخته = بسته → مسیر امن (رله)
}

/** شاهد زندهٔ فراخوانی واقعی: نتیجهٔ مسیر مستقیم همان لحظه ثبت می‌شود */
export function markDirectOutcome(host: string, ok: boolean, httpStatus?: number): void {
  if (!host) return;
  hostCache.set(host, {
    host,
    verdict: ok ? "reachable" : "unreachable",
    httpStatus: httpStatus ?? null,
    latencyMs: null,
    checkedAt: Date.now(),
    error: ok ? null : "شاهد زندهٔ فراخوانی: خطای شبکه در مسیر مستقیم",
  });
  schedulePersist();
}

/** ثبت تصمیم مسیریابی — گزارش زندهٔ تنظیمات (/api/connection/direct-probe) */
export function noteRouteDecision(host: string, route: DirectRouteKind): void {
  if (!host) return;
  routeCounters[route] = (routeCounters[route] ?? 0) + 1;
  routeLog.push({ at: Date.now(), host, route });
  if (routeLog.length > ROUTE_LOG_CAP) routeLog.splice(0, routeLog.length - ROUTE_LOG_CAP);
}

/** داوری کلان فایروال از وضعیت میزبانها */
export function firewallVerdictOf(states: DirectHostState[]): DirectFirewallVerdict {
  const verdicts = states.map((s) => s.verdict);
  if (verdicts.some((v) => v === "unknown")) return "unknown";
  if (verdicts.every((v) => v === "reachable")) return "inactive"; // فایروال غیرفعال
  if (verdicts.every((v) => v === "unreachable")) return "active"; // فایروال فعال
  return "mixed";
}

/** گزارش کامل برای روت و UI */
export function directRouteReport(): DirectRouteReport {
  const states = DIRECT_PROBE_HOSTS.map((h) => hostCache.get(h) ?? unknownState(h));
  return {
    mode: directProbeMode(),
    firewall: firewallVerdictOf(states),
    hosts: states,
    ttlMs: DIRECT_PROBE_TTL_MS,
    intervalMs: DIRECT_PROBE_INTERVAL_MS,
    routeCounters: { ...routeCounters },
    recentDecisions: [...routeLog].slice(-30).reverse(),
  };
}

/** سنجش دوره‌ای پس‌زمینه — فقط سمت سرورِ اجرا؛ در تست هرگز */
export function startDirectProbeBackground(): void {
  if (backgroundStarted) return;
  if (isTestEnv() || typeof window !== "undefined") return;
  if (directProbeMode() !== "auto") return;
  backgroundStarted = true;
  const tick = () => {
    void Promise.allSettled(DIRECT_PROBE_HOSTS.map((h) => refreshHost(h)));
  };
  const t = setInterval(tick, DIRECT_PROBE_INTERVAL_MS);
  t.unref?.();
  tick();
}
