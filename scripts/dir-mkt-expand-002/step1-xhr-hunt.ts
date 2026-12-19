/**
 * DIR-MKT-EXPAND-002 · گام اول — شکار XHR صفحهٔ «لیست درخواست ها» پنل آذرملک
 * (چه اندپوینتی صدا می‌شود؟ در حالت خالی هم ساختار لود می‌شود)
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

const PW_CORE = "/opt/zcode/rt/runtime/node_modules/playwright-core/index.mjs";
const CHROME = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";

async function main(): Promise<void> {
  const session = await readMotherSession(null, "azarmelk").catch(() => null);
  if (!session) throw new Error("no vault session");

  const { chromium } = (await import(PW_CORE)) as typeof import("playwright-core");
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const context = await browser.newContext({ locale: "fa-IR", timezoneId: "Asia/Tehran" });
  if (session.cookies.length > 0) {
    await context.addCookies(session.cookies.map((c) => ({ ...c, expires: c.expires > 0 ? c.expires : -1 })) as never);
  }
  await context.addInitScript((ls: Record<string, string>) => {
    for (const [k, v] of Object.entries(ls)) {
      try { window.localStorage.setItem(k, v); } catch { /* noop */ }
    }
  }, session.localStorage ?? {});

  const page = await context.newPage();
  const xhrs: string[] = [];
  page.on("request", (r) => {
    const u = r.url();
    if (u.includes("api.azarmelk.com")) xhrs.push(`${r.method()} ${u.replace("https://api.azarmelk.com", "")}`);
  });
  await page.goto("https://azarmelk.com/user-panel/estate-request", { waitUntil: "networkidle", timeout: 40_000 }).catch(() => undefined);
  await page.waitForTimeout(4000);
  // کلیک روی تب‌های «بایگانی» / «حذف» شاید XHR دیگری صدا کند — فقط برای کشف
  console.log("== XHR calls on estate-request page:");
  for (const x of [...new Set(xhrs)]) console.log("  ", x);
  await browser.close();
}

main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
