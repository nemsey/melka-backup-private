/**
 * DIR-MKT-EXPAND-002 · گام سوم — تلاش مرورگر واقعی برای ملکتون:
 * شاید WAF ابری، اثر انگشت TLS را می‌سنجد (curl/bun-fetch رد؛ کروم پذیرفته شود).
 */
const PW_CORE = "/opt/zcode/rt/runtime/node_modules/playwright-core/index.mjs";
const CHROME = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";

const { chromium } = (await import(PW_CORE)) as typeof import("playwright-core");
const browser = await chromium.launch({ headless: true, executablePath: CHROME });
const page = await browser.newPage({ locale: "fa-IR", timezoneId: "Asia/Tehran" });
const failures: string[] = [];
page.on("requestfailed", (r) => failures.push(`${r.url().slice(0, 90)} → ${r.failure()?.errorText}`));

for (const url of ["https://melketun.app/login", "https://melketun.com/"]) {
  try {
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 35_000 }).catch(() => null);
    await page.waitForTimeout(2500);
    console.log(`${url} → HTTP ${res?.status() ?? "?"} title=${(await page.title()).slice(0, 50)}`);
    const bodyHead = (await page.evaluate(() => document.body?.innerText.slice(0, 300) ?? "")).replace(/\n{2,}/g, " | ");
    console.log(`   body: ${bodyHead.slice(0, 220)}`);
  } catch (e) {
    console.log(`${url} → ERR ${e instanceof Error ? e.message.slice(0, 90) : e}`);
  }
}
if (failures.length > 0) console.log("failures:", failures.slice(0, 4));
await browser.close();
process.exit(0);
