/**
 * DIR-TOKEN-EXTRACT-001 — شنود کامل ناوبری پنل با سشن خزانه (Playwright)
 * همهٔ درخواست‌های شبکه + وضعیت پاسخ‌ها ثبت می‌شود (بدون چاپ راز).
 * استفاده: bun scripts/browse-panel.ts <deptKey>
 */
import { readMotherSession } from "../src/lib/integrations/jahat/session-vault";
import { getJahatDepartment } from "../src/lib/integrations/jahat/departments";

const deptKey = process.argv[2] as "kalanshahr" | "royalmelk" | "azarmelk";
const dept = getJahatDepartment(deptKey);
if (!dept) { console.error("unknown dept"); process.exit(1); }

const s = await readMotherSession(null, deptKey);
if (!s) { console.error("no vault session for", deptKey); process.exit(1); }

const panel = new URL(dept.panelWebsite ?? dept.website);
console.log(`panel=${panel.origin} cookies=${s.cookies.length} lsKeys=${Object.keys(s.localStorage).join(",")}`);

const pw = await import("playwright");
const browser = await pw.chromium.launch({ headless: true });
const context = await browser.newContext({ locale: "fa-IR", timezoneId: "Asia/Tehran" });
if (s.cookies.length > 0) await context.addCookies(s.cookies as any);
await context.addInitScript((ls: Record<string, string>) => {
  for (const [k, v] of Object.entries(ls)) { try { localStorage.setItem(k, v); } catch {} }
}, s.localStorage);
const page = await context.newPage();

const log: string[] = [];
page.on("request", (req) => {
  const h = req.headers();
  const auth = h["authorization"] ?? h["x-site-token"] ?? "";
  log.push(`>> ${req.method()} ${req.url().slice(0, 130)} auth=${auth ? "yes(" + auth.slice(0, 12) + "…)" : "no"}`);
});
page.on("response", (res) => {
  log.push(`<< ${res.status()} ${res.url().slice(0, 130)}`);
});

for (const path of ["/dashboard", "/requests", "/files", "/"]) {
  log.push(`\n===== GOTO ${path} =====`);
  try {
    await page.goto(new URL(path, panel.origin).toString(), { waitUntil: "networkidle", timeout: 45_000 });
    log.push(`FINAL URL: ${page.url()}`);
    // اسکرول برای بارگذاری تنبل
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 3)).catch(() => undefined);
    await page.waitForTimeout(2500);
  } catch (e) {
    log.push(`GOTO ERROR/timeout: ${String(e).slice(0, 100)}`);
  }
}

// localStorage نهایی + کوکی‌ها
const finalLs = await page.evaluate(() => JSON.stringify(Object.keys(localStorage)));
log.push(`FINAL localStorage keys: ${finalLs.slice(0, 200)}`);
log.push(`FINAL url: ${page.url()}`);

console.log(log.join("\n"));
await browser.close();
process.exit(0);
