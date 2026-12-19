/**
 * DIR-MKT-EXPAND-002 · گام اول — شاهد زندهٔ M2 با فیلتر AZM:
 * دیدن ستون «کد درخواست» برای ردیف‌های آذرملک (وضعیت فعلی).
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

const PW_CORE = "/opt/zcode/rt/runtime/node_modules/playwright-core/index.mjs";
const CHROME = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";
const OUT = "scripts/dir-mkt-expand-002/step1-m2-view.json";

async function main(): Promise<void> {
  const { chromium } = (await import(PW_CORE)) as typeof import("playwright-core");
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on("console", (m) => { if (m.type() === "error") console.log("[console.error]", m.text().slice(0, 120)); });

  await page.goto("http://localhost:3000/", { waitUntil: "networkidle", timeout: 40_000 });
  // ورود با کد مدیر — از env پروژه (بدون چاپ)
  const code = process.env.MASTER_ACCESS_CODE ?? "";
  if (!code) throw new Error("MASTER_ACCESS_CODE env not set — run with: MASTER_ACCESS_CODE=$(grep MASTER .env.local | cut -d= -f2) bun ...");
  await page.fill("input[type=password], input[inputmode=numeric]", code).catch(() => undefined);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(4000);

  // رفتن به کاشی M2 (فهرست درخواست)
  await page.evaluate(() => { window.location.hash = ""; });
  await page.goto("http://localhost:3000/", { waitUntil: "networkidle", timeout: 40_000 });
  await page.waitForTimeout(2500);

  // کاشی‌ها را جستجو — کلیک روی «فهرست درخواست»
  const tiles = await page.evaluate(() => Array.from(document.querySelectorAll("button, a, [role=button]")).map((el) => (el.textContent ?? "").trim()).filter((t) => t.includes("درخواست")).slice(0, 5));
  console.log("tiles with درخواست:", tiles);

  const clicked = await page.getByText(/فهرست درخواست|درخواست‌ها/).first().click({ timeout: 8000 }).then(() => true).catch(() => false);
  console.log("clicked tile:", clicked);
  await page.waitForTimeout(4000);

  // کلیک چیپ AZM
  const chip = page.getByText(/درخواست‌های دپارتمان AZM|آگهی‌های دپارتمان AZM/).first();
  const chipOk = await chip.click({ timeout: 8000 }).then(() => true).catch(() => false);
  console.log("azm chip clicked:", chipOk);
  await page.waitForTimeout(3500);

  // استخراج ستون کد درخواست از جدول
  const codes = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll("table tbody tr"));
    return rows.slice(0, 5).map((tr) =>
      Array.from(tr.querySelectorAll("td")).slice(1, 4).map((td) => (td.textContent ?? "").trim().slice(0, 80)),
    );
  });
  console.log("first cells (row-major, first 3 cols):");
  for (const r of codes) console.log("  ", JSON.stringify(r));

  await page.screenshot({ path: "scripts/dir-mkt-expand-002/step1-m2-azm-now.png", fullPage: false });
  const { writeFileSync } = await import("node:fs");
  writeFileSync(OUT, JSON.stringify({ tiles, clicked, chipOk, codes }, null, 2), "utf8");
  await browser.close();
}

main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
