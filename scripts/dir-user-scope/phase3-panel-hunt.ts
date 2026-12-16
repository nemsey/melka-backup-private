/**
 * DIR-USER-SCOPE-EXTRACTION · فاز ۳ (P0) — شکار با Playwright از پنل کاربری
 * ---------------------------------------------------------------------------
 * «با استفاده از headless-jahat.ts و Context Injection (سشن خزانه)، پنل وب هر
 *  سه دپارتمان را باز کن… صفحات قابل دسترسی با نقش USER را کاوش کن:
 *  آگهی‌های من · درخواست‌های من · علاقه‌مندی‌ها · مشاوران من» + Request Interceptor.
 *
 * اجرا با playwright-core ایزوله (/tmp/pw) + کرومِ کش‌شده — node_modules تولید دست‌نخورده.
 * هر پاسخ XHR/Fetch با فیلد تماس مالک/متقاضی شکار و به صفحه‌ای که آن را خواست، نسبت
 * داده می‌شود (قانون ۲۰: AuditLog هر صفحه + هر شکار).
 * خروجی: download/DIR-USER-SCOPE-EXTRACTION/phase3-panel-hunt.json + اسکرین‌شات‌ها
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";
import { db } from "../../src/lib/db";

const PW_CORE = "/tmp/pw/node_modules/playwright-core/index.mjs";
const CHROME = "/home/z/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome";
const OUT = "download/DIR-USER-SCOPE-EXTRACTION/phase3-panel-hunt.json";
const SHOTS = "download/DIR-USER-SCOPE-EXTRACTION/phase3-screens";

/* صفحات پنل کاربری هر دپارتمان (فرضیه‌های حکم: آگهی‌های من، درخواست‌های من،
 * علاقه‌مندی‌ها، مشاوران من، پروفایل) — پنل واقعی v2: panel.<domain>؛
 * آذرملک: سایت خودش (user-panel). */
const PANEL_PAGES: Record<string, { host: string; pages: Array<{ path: string; label: string }> }> = {
  kalanshahr: {
    host: "https://panel.kalanshahr.com",
    pages: [
      { path: "/", label: "ورودی پنل" },
      { path: "/dashboard", label: "داشبورد" },
      { path: "/files", label: "آگهی‌های من / فایل‌ها" },
      { path: "/requests", label: "درخواست‌های من" },
      { path: "/favorites", label: "علاقه‌مندی‌ها" },
      { path: "/customers", label: "مشتریان/مشاوران من" },
      { path: "/profile", label: "پروفایل کاربری" },
    ],
  },
  royalmelk: {
    host: "https://panel.royalmelk.com",
    pages: [
      { path: "/", label: "ورودی پنل" },
      { path: "/dashboard", label: "داشبورد" },
      { path: "/files", label: "آگهی‌های من / فایل‌ها" },
      { path: "/requests", label: "درخواست‌های من" },
      { path: "/favorites", label: "علاقه‌مندی‌ها" },
      { path: "/customers", label: "مشتریان/مشاوران من" },
      { path: "/profile", label: "پروفایل کاربری" },
    ],
  },
  azarmelk: {
    host: "https://azarmelk.com",
    pages: [
      { path: "/", label: "خانهٔ سایت" },
      { path: "/user-panel", label: "پنل کاربری" },
      { path: "/user-panel/requests", label: "درخواست‌های من" },
      { path: "/user-panel/requests/buy", label: "درخواست خرید" },
      { path: "/user-panel/requests/sell", label: "درخواست فروش" },
      { path: "/user-panel/favorites", label: "علاقه‌مندی‌ها" },
      { path: "/advisors", label: "مشاوران" },
    ],
  },
};

const CONTACT_PATTERNS = [
  /"(ownerName|ownerMobile|ownerPhone)"/i,
  /"(customerName|customerMobile|customerPhone)"/i,
  /"(requesterName|requesterPhone)"/i,
  /"(firstName|lastName|fullName)"\s*:\s*"[^"]+"\s*,[^}]*"(phoneNumber|mobile)"/i,
  /"phoneNumber"\s*:\s*"09\d{9}"/,
  /"(position)"\s*:\s*"(مالک|مشتری)"/i,
];

async function auditHunt(detail: string): Promise<void> {
  try {
    await db.auditLog.create({
      data: { action: "USER_SCOPE_PANEL_HUNT", actor: "dir-user-scope-extraction/phase3", detail: `${new Date().toISOString()} :: ${detail}` },
    });
  } catch { /* شاهد JSON حفظ می‌شود (قانون ۱۸) */ }
}

async function huntDept(key: string) {
  const cfg = PANEL_PAGES[key];
  const session = await readMotherSession(null, key).catch(() => null);
  const result: {
    system: string;
    panelHost: string;
    sessionInjected: boolean;
    pages: Array<{ path: string; label: string; finalUrl: string; title: string; httpStatus: number | null; dataEndpoints: string[]; contactHits: number; screenshot: string | null; bouncedToLogin: boolean }>;
    capturedRequests: Array<{ page: string; url: string; status: number; hasContact: boolean; sample: string }>;
    localStorageAfter: Record<string, string>;
    error: string | null;
  } = {
    system: key,
    panelHost: cfg.host,
    sessionInjected: Boolean(session),
    pages: [],
    capturedRequests: [],
    localStorageAfter: {},
    error: null,
  };
  if (!session) {
    result.error = "سشن مادر در خزانه نیست";
    return result;
  }

  const { chromium } = (await import(PW_CORE)) as typeof import("playwright-core");
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const context = await browser.newContext({ locale: "fa-IR", timezoneId: "Asia/Tehran", viewport: { width: 1366, height: 900 } });
  // تزریق سشن مادر (Context Injection عین headless-jahat)
  if (session.cookies.length > 0) {
    await context.addCookies(session.cookies.map((c) => ({ ...c, expires: c.expires > 0 ? c.expires : -1 })) as never);
  }
  await context.addInitScript((ls: Record<string, string>) => {
    for (const [k, v] of Object.entries(ls)) {
      try { window.localStorage.setItem(k, v); } catch { /* sandbox صفحه */ }
    }
  }, session.localStorage ?? {});

  const page = await context.newPage();
  let currentPageLabel = "(pre-nav)";
  page.on("response", async (res) => {
    try {
      const url = res.url();
      if (!/\/api\/|\/api\./.test(url)) return;
      const status = res.status();
      const ct = res.headers()["content-type"] ?? "";
      if (!ct.includes("json")) return;
      const body = (await res.text().catch(() => "")).slice(0, 60_000);
      const hasContact = CONTACT_PATTERNS.some((re) => re.test(body));
      if (status === 401 || status === 403 || status === 402) {
        await auditHunt(`${key} [${currentPageLabel}] ${res.request().method()} ${url.replace(cfg.host, "")} → ${status}`);
      }
      if (body.length > 0) {
        result.capturedRequests.push({
          page: currentPageLabel,
          url: url.replace(/^https:\/\//, ""),
          status,
          hasContact,
          sample: hasContact ? body.slice(0, 200) : "",
        });
      }
    } catch { /* پاسخ ناخوانا */ }
  });

  for (const p of cfg.pages) {
    currentPageLabel = `${p.path} (${p.label})`;
    const entry: NonNullable<typeof result.pages>[number] = {
      path: p.path, label: p.label, finalUrl: "", title: "", httpStatus: null,
      dataEndpoints: [], contactHits: 0, screenshot: null, bouncedToLogin: false,
    };
    try {
      const res = await page.goto(`${cfg.host}${p.path}`, { waitUntil: "networkidle", timeout: 30_000 }).catch(() => null);
      entry.httpStatus = res?.status() ?? null;
      await page.waitForTimeout(2500);
      entry.finalUrl = page.url();
      entry.title = await page.title();
      entry.bouncedToLogin = /login|auth|sign-?in/i.test(entry.finalUrl);
      // اندپوینت‌های دادهٔ این صفحه (از شکارهای همین صفحه)
      const forPage = result.capturedRequests.filter((r) => r.page === currentPageLabel);
      entry.dataEndpoints = [...new Set(forPage.map((r) => r.url.split("?")[0]))].slice(0, 12);
      entry.contactHits = forPage.filter((r) => r.hasContact).length;
      const shot = `${SHOTS}/${key}${p.path.replace(/\//g, "_") || "_root"}.png`;
      await page.screenshot({ path: shot, fullPage: false }).catch(() => undefined);
      entry.screenshot = shot.replace("download/", "");
      await auditHunt(`${key} صفحه ${p.path} «${p.label}» باز شد → final=${entry.finalUrl.slice(0, 90)} contactHits=${entry.contactHits}`);
    } catch (err) {
      entry.finalUrl = `ERR ${err instanceof Error ? err.message : ""}`;
    }
    result.pages.push(entry);
  }

  // localStorage پس از گشت‌وگذار (چرخش توکن پنل → خزانه بازمی‌گردد در ادغام فاز ۵)
  try {
    result.localStorageAfter = await page.evaluate(() => Object.fromEntries(Object.entries(window.localStorage)));
  } catch { /* صفحه بسته */ }
  await browser.close();
  return result;
}

/* ─── اجرا ─── */
// فیلتر سیستم (اجرای مجدد تک‌سیستمی): bun scripts/dir-user-scope/phase3-panel-hunt.ts [deptKey]
const ONLY = process.argv[2] as string | undefined;
const prevText = await Bun.file(OUT).text().catch(() => "");
const prevJson = prevText ? (JSON.parse(prevText) as { full?: unknown[] }) : null;
await Bun.write(OUT, "");
const results: unknown[] = [];
for (const r of (prevJson?.full ?? []) as unknown[]) {
  const sys = (r as { system: string }).system;
  if (ONLY && sys === ONLY) continue; // همین سیستم بازتولید می‌شود
  results.push(r);
}
for (const key of (ONLY ? [ONLY] : ["kalanshahr", "royalmelk", "azarmelk"]) as string[]) {
  console.log(`\n===== HUNT ${key} =====`);
  const r = await huntDept(key).catch((err) => ({ system: key, error: String(err), pages: [], capturedRequests: [], sessionInjected: false, panelHost: "", localStorageAfter: {} }));
  for (const p of r.pages) console.log(`  ${p.httpStatus ?? "?"} ${p.path.padEnd(24)} «${p.label}» → ${p.bouncedToLogin ? "AUTH-BOUNCE" : "OK"} contactHits=${p.contactHits} apis=${p.dataEndpoints.length}`);
  console.log(`  captured XHR: ${r.capturedRequests.length} · contact-bearing: ${r.capturedRequests.filter((c) => c.hasContact).length}`);
  results.push(r);
}
const out = {
  directive: "DIR-USER-SCOPE-EXTRACTION · فاز ۳ — شکار Playwright پنل کاربری (P0)",
  at: new Date().toISOString(),
  law20: "هر صفحه و هر شکار در AuditLog (action=USER_SCOPE_PANEL_HUNT) ثبت شد",
  pagesOpened: results.reduce((a, b) => a + b.pages.length, 0),
  systems: results.map((r) => ({
    system: r.system,
    panelHost: r.panelHost,
    sessionInjected: r.sessionInjected,
    pagesOpened: r.pages.length,
    authBounced: r.pages.filter((p) => p.bouncedToLogin).length,
    pagesWithData: r.pages.filter((p) => p.dataEndpoints.length > 0).length,
    contactHits: r.pages.reduce((a, b) => a + b.contactHits, 0),
    error: r.error ?? null,
  })),
  full: results,
};
await Bun.write(OUT, JSON.stringify(out, null, 2));
console.log(`\nTOTAL pages opened: ${out.pagesOpened}`);
console.log(`written: ${OUT}`);
process.exit(0);
