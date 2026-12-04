/**
 * tests/dir-direct-smart-001.test.ts — سوئیت تخصصی DIR-DIRECT-SMART-001
 * ---------------------------------------------------------------------------
 * دستور مالک (۲۰۲۶-۱۲-۰۵ · اولاً/ثانیاً/ثالثاً):
 *   اولاً — شناخت فراژرف معماری اتصال ملکا ↔ سامانه‌های ملک تبریز (arm/pm/gap/melk)
 *   ثانیاً — آزمون زندهٔ فایروال (فعال/غیرفعال) و امکان دسترسی مستقیم سرور (چین)
 *   ثالثاً — راهکار هوشمند و فوق پیشرفته: در صورت غیرفعال‌بودن فایروال،
 *            بروزرسانی فهرستهای چهارگانه و ثبت فایل کاشی فایل‌یابی «مستقیم و
 *            بدون واسطهٔ رلهٔ ترموکس» انجام شود.
 *
 * این سوئیت هستهٔ پیاده‌سازی را آزمون میکند:
 *   · direct-probe.ts: داوری مسیر مستقیم هر میزبان + داوری کلان فایروال
 *   · proxy.ts (منبع یگانهٔ تصمیم): فایروال باز → مستقیم؛ بسته → رله
 *   · جایگزینهای هوشمند proxyFetch: direct-fallback / relay-fallback + امنیت POST
 *   · روت /api/connection/direct-probe و بخش UI تنظیمات
 */

import { describe, expect, test, beforeAll, afterEach } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

Object.assign(process.env, {
  NODE_ENV: process.env.NODE_ENV ?? "test",
  DATABASE_URL: process.env.DATABASE_URL ?? "file:/home/z/my-project/db/test.db",
  MELK_TOKEN_KEY: process.env.MELK_TOKEN_KEY ?? "test-only-key-not-a-real-secret",
});

const ROOT = "/home/z/my-project";

const PROXY_LIB = readFileSync(join(ROOT, "src/lib/melk-api/proxy.ts"), "utf8");
const CLIENT_LIB = readFileSync(join(ROOT, "src/lib/melk-api/client.ts"), "utf8");
const PROBE_LIB = readFileSync(join(ROOT, "src/lib/melk-api/direct-probe.ts"), "utf8");
const ROUTE_FILE = readFileSync(join(ROOT, "src/app/api/connection/direct-probe/route.ts"), "utf8");
const SECTION_FILE = readFileSync(join(ROOT, "src/core/tiles/tiles/settings/DirectRouteSection.tsx"), "utf8");
const SETTINGS_PAGE = readFileSync(join(ROOT, "src/core/tiles/tiles/settings/SettingsPage.tsx"), "utf8");

const ARM_URL = "https://arus-api.melketabriz.ir/api/apm/properties/list";
const PM_URL = "https://pm-api.melketabriz.ir/api/realtors/list";
const DIVAR_URL = "https://api.divar.ir/v8/postlist/w/search";

/* ═══════════════════════ هستهٔ پروب فایروال ═══════════════════════ */

describe("DIR-DIRECT-SMART-001 · هستهٔ پروب فایروال (direct-probe.ts)", () => {
  let probe: typeof import("@/lib/melk-api/direct-probe");

  beforeAll(() => {
    probe = require("@/lib/melk-api/direct-probe");
    probe.__resetDirectProbeForTests();
  });
  afterEach(() => probe.__resetDirectProbeForTests());

  test("۱-۱ محیط تست: مسیر مستقیم پیش‌فرض «بسته» — بدون لمس شبکهٔ واقعی", async () => {
    await expect(probe.isDirectRouteOpen(ARM_URL)).resolves.toBe(false);
  });

  test("۱-۲ بازبینی تست: فایروال باز → مسیر مستقیم باز اعلام می‌شود", async () => {
    probe.__setDirectRouteOverrideForTests(() => true);
    try {
      await expect(probe.isDirectRouteOpen(ARM_URL)).resolves.toBe(true);
    } finally {
      probe.__setDirectRouteOverrideForTests(null);
    }
  });

  test("۱-۳ سنجش فیزیکی: هر پاسخ HTTP (هر وضعیتی، حتی 403) = مسیر باز", async () => {
    const orig = globalThis.fetch;
    globalThis.fetch = (async () => new Response("", { status: 403 })) as unknown as typeof fetch;
    try {
      const st = await probe.probeDirectHost("arus-api.melketabriz.ir");
      expect(st.verdict).toBe("reachable");
      expect(st.httpStatus).toBe(403);
      expect(st.checkedAt).not.toBeNull();
    } finally {
      globalThis.fetch = orig;
    }
  });

  test("۱-۴ سنجش فیزیکی: خطای شبکه = مسدود با شرح خطا", async () => {
    const orig = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    try {
      const st = await probe.probeDirectHost("pm-api.melketabriz.ir");
      expect(st.verdict).toBe("unreachable");
      expect(st.error).toContain("fetch failed");
    } finally {
      globalThis.fetch = orig;
    }
  });

  test("۱-۵ داوری کلان فایروال: غیرفعال/فعال/ترکیبی + ثبت مسیر و شمارش", () => {
    for (const h of probe.DIRECT_PROBE_HOSTS) probe.markDirectOutcome(h, true, 200);
    expect(probe.firewallVerdictOf(probe.directRouteReport().hosts)).toBe("inactive");
    for (const h of probe.DIRECT_PROBE_HOSTS) probe.markDirectOutcome(h, false);
    expect(probe.firewallVerdictOf(probe.directRouteReport().hosts)).toBe("active");
    probe.markDirectOutcome("arus-api.melketabriz.ir", true, 200);
    expect(probe.firewallVerdictOf(probe.directRouteReport().hosts)).toBe("mixed");
    probe.noteRouteDecision("arus-api.melketabriz.ir", "direct");
    const rep = probe.directRouteReport();
    expect(rep.routeCounters.direct).toBe(1);
    expect(rep.recentDecisions[0]?.route).toBe("direct");
  });

  test("۱-۶ کلید اپراتوری MELK_DIRECT_PROBE: off = همیشه رله · force = همیشه مستقیم", async () => {
    const prev = process.env.MELK_DIRECT_PROBE;
    try {
      process.env.MELK_DIRECT_PROBE = "off";
      await expect(probe.isDirectRouteOpen(ARM_URL)).resolves.toBe(false);
      process.env.MELK_DIRECT_PROBE = "force";
      await expect(probe.isDirectRouteOpen(ARM_URL)).resolves.toBe(true);
    } finally {
      if (prev === undefined) delete process.env.MELK_DIRECT_PROBE;
      else process.env.MELK_DIRECT_PROBE = prev;
    }
  });
});

/* ═══════════════════════ مسیریاب هوشمند — منبع یگانهٔ تصمیم ═══════════════════════ */

describe("DIR-DIRECT-SMART-001 · مسیریاب هوشمند (shouldRouteViaRelay)", () => {
  let proxy: typeof import("@/lib/melk-api/proxy");
  let probe: typeof import("@/lib/melk-api/direct-probe");

  beforeAll(() => {
    proxy = require("@/lib/melk-api/proxy");
    probe = require("@/lib/melk-api/direct-probe");
  });

  test("۲-۱ فایروال باز + حالت رلهٔ سراسری: مسیر مستقیم — بدون رلهٔ ترموکس (عین دستور ثالثاً)", async () => {
    probe.__setDirectRouteOverrideForTests(() => true);
    process.env.MELK_ARM_RELAY_MODE = "mobile";
    try {
      await expect(proxy.shouldRouteViaRelay(ARM_URL)).resolves.toBe(false);
      await expect(proxy.shouldRouteViaRelay(PM_URL)).resolves.toBe(false);
      await expect(proxy.shouldRouteViaRelay(DIVAR_URL)).resolves.toBe(false); // دیوار هرگز
    } finally {
      probe.__setDirectRouteOverrideForTests(null);
      process.env.MELK_ARM_RELAY_MODE = "";
    }
  });

  test("۲-۲ فایروال بسته (پیش‌فرض تست) + حالت رلهٔ سراسری: رلهٔ ترموکس — عین رفتار PN-031", async () => {
    process.env.MELK_ARM_RELAY_MODE = "mobile";
    try {
      await expect(proxy.shouldRouteViaRelay(ARM_URL)).resolves.toBe(true);
      await expect(proxy.shouldRouteViaRelay(DIVAR_URL)).resolves.toBe(false);
    } finally {
      process.env.MELK_ARM_RELAY_MODE = "";
    }
  });

  test("۲-۳ قرارداد ساختاری: هستهٔ پروب + تصمیم هوشمند + جایگزینها در نقطهٔ یگانه", () => {
    expect(PROXY_LIB).toContain("isDirectRouteOpen");
    expect(PROXY_LIB).toContain("relayModeActive() ||");
    expect(PROXY_LIB).toContain('"direct-fallback"');
    expect(PROXY_LIB).toContain('"relay-fallback"');
    expect(PROBE_LIB).toContain("export async function isDirectRouteOpen");
    expect(PROBE_LIB).toContain("export function markDirectOutcome");
    // armCall: مهلت هم از همان تصمیم هوشمند (منبع یگانه)
    expect(CLIENT_LIB).toContain("const relayRouted = await shouldRouteViaRelay(url);");
  });
});

/* ═══════════════════════ جایگزینهای هوشمند proxyFetch ═══════════════════════ */

describe("DIR-DIRECT-SMART-001 · جایگزینهای هوشمند (proxyFetch)", () => {
  let proxy: typeof import("@/lib/melk-api/proxy");
  let probe: typeof import("@/lib/melk-api/direct-probe");

  beforeAll(() => {
    proxy = require("@/lib/melk-api/proxy");
    probe = require("@/lib/melk-api/direct-probe");
    // ایزولهٔ DB تست: هیچ دستگاه رلهٔ برخطی نباشد (جایگزین مستقیم آزمونپذیر باشد)
    const { db } = require("@/lib/db");
    void db.relayDevice.deleteMany({}).catch(() => undefined);
  });
  afterEach(() => probe.__resetDirectProbeForTests());

  test("۳-۱ GET مستقیم با خطای شبکه + رلهٔ آفلاین → خطای اصلی مستقیم پرتاب می‌شود؛ داوری «مسدود» ثبت", async () => {
    const orig = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    try {
      await expect(proxy.proxyFetch(ARM_URL, { method: "GET" })).rejects.toThrow("fetch failed");
      expect(calls).toBe(1); // تکرارِ ارسال نکرد — رلهٔ آفلاین صادقانه رد شد و خطای اصلی برگشت
      const rep = probe.directRouteReport();
      expect(rep.hosts.find((h) => h.host === "arus-api.melketabriz.ir")?.verdict).toBe("unreachable");
    } finally {
      globalThis.fetch = orig;
    }
  });

  test("۳-۲ رلهٔ آفلاین (RelayOfflineError) → جایگزین مستقیم موفق (direct-fallback)", async () => {
    const orig = globalThis.fetch;
    process.env.MELK_ARM_RELAY_MODE = "mobile";
    globalThis.fetch = (async () => new Response("ok", { status: 200 })) as unknown as typeof fetch;
    try {
      const res = await proxy.proxyFetch(ARM_URL, { method: "GET" });
      expect(res.status).toBe(200);
      expect(await res.text()).toBe("ok");
      const rep = probe.directRouteReport();
      expect(rep.routeCounters["direct-fallback"]).toBe(1);
      expect(rep.hosts.find((h) => h.host === "arus-api.melketabriz.ir")?.verdict).toBe("reachable");
    } finally {
      process.env.MELK_ARM_RELAY_MODE = "";
      globalThis.fetch = orig;
    }
  });

  test("۳-۳ POST مستقیم با خطای شبکه: تکرار از رله نمی‌شود (امنیت ارسال) — فقط داوری مسدود ثبت", async () => {
    const orig = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    try {
      await expect(proxy.proxyFetch(ARM_URL, { method: "POST", body: "{}" })).rejects.toThrow("fetch failed");
      expect(calls).toBe(1);
      const rep = probe.directRouteReport();
      expect(rep.routeCounters["relay-fallback"]).toBe(0);
      expect(rep.hosts.find((h) => h.host === "arus-api.melketabriz.ir")?.verdict).toBe("unreachable");
    } finally {
      globalThis.fetch = orig;
    }
  });

  test("۳-۴ لغو فراخوان (AbortError) خطای شبکهٔ قطعی نیست — نه جایگزین، نه تغییر داوری", async () => {
    const orig = globalThis.fetch;
    const abortErr = new Error("This operation was aborted");
    abortErr.name = "AbortError";
    globalThis.fetch = (async () => {
      throw abortErr;
    }) as unknown as typeof fetch;
    try {
      await expect(proxy.proxyFetch(ARM_URL, { method: "GET" })).rejects.toThrow();
      const rep = probe.directRouteReport();
      expect(rep.routeCounters["relay-fallback"]).toBe(0);
      expect(rep.hosts.find((h) => h.host === "arus-api.melketabriz.ir")?.verdict).not.toBe("unreachable");
    } finally {
      globalThis.fetch = orig;
    }
  });

  test("۳-۵ مرزهای isNetworkLevelFailure (خالص)", () => {
    expect(proxy.isNetworkLevelFailure(new TypeError("fetch failed"))).toBe(true);
    const abortErr = new Error("aborted");
    abortErr.name = "AbortError";
    expect(proxy.isNetworkLevelFailure(abortErr)).toBe(false);
    const timeoutErr = new Error("aborted");
    timeoutErr.name = "TimeoutError";
    expect(proxy.isNetworkLevelFailure(timeoutErr)).toBe(false);
    const resetErr = new Error("read ECONNRESET");
    expect(proxy.isNetworkLevelFailure(resetErr)).toBe(true);
    expect(proxy.isNetworkLevelFailure(new Error("some business error"))).toBe(false);
  });

  test("۳-۶ فراخوانی مستقیم موفق → شاهد «در دسترس» + ثبت مسیر direct", async () => {
    const orig = globalThis.fetch;
    globalThis.fetch = (async () => new Response("", { status: 201 })) as unknown as typeof fetch;
    try {
      const res = await proxy.proxyFetch(ARM_URL, { method: "GET" });
      expect(res.status).toBe(201);
      const rep = probe.directRouteReport();
      expect(rep.routeCounters.direct).toBe(1);
      expect(rep.hosts.find((h) => h.host === "arus-api.melketabriz.ir")?.httpStatus).toBe(201);
    } finally {
      globalThis.fetch = orig;
    }
  });
});

/* ═══════════════════════ روت و UI ═══════════════════════ */

describe("DIR-DIRECT-SMART-001 · روت و UI", () => {
  test("۴-۱ روت /api/connection/direct-probe: گارد نشست + سنجش زندهٔ refresh + پیام فارسی داوری", () => {
    expect(ROUTE_FILE).toContain("requireSessionAsync");
    expect(ROUTE_FILE).toContain("probeAllDirectHosts");
    expect(ROUTE_FILE).toContain('get("refresh") === "1"');
    expect(ROUTE_FILE).toContain("inactive");
    expect(ROUTE_FILE).toContain("active");
  });

  test("۴-۲ بخش تنظیمات: بنر فایروال + میزبانها + گزارش مسیریابی + ثبت در SettingsPage", () => {
    expect(SECTION_FILE).toContain("بررسی مجدد فایروال");
    expect(SECTION_FILE).toContain("/api/connection/direct-probe");
    expect(SECTION_FILE).toContain("گزارش مسیریابی زنده");
    expect(SETTINGS_PAGE).toContain("DirectRouteSection");
    expect(SETTINGS_PAGE.indexOf("DirectRouteSection")).toBeGreaterThan(
      SETTINGS_PAGE.indexOf("MelkTabrizConnectionSection")
    );
  });
});
