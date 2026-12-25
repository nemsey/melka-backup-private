import { chromium } from "playwright";
const code = String(process.env.MASTER_ACCESS_CODE ?? "80211186");
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 420, height: 900 } })).newPage();
await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(1200);
await page.locator('input[type="password"]').first().fill(code);
await page.locator("button", { hasText: "ورود به ملکا" }).click();
await page.waitForTimeout(6000);
// یافتن کارت کارشناسان روی داشبورد
const full = await page.evaluate(() => document.body.innerText);
console.log("has کارشناسان on home:", full.includes("کارشناسان"));
// همهٔ دکمه‌ها/لینک‌های کارشناسان
const cands = page.locator("text=کارشناسان");
const n = await cands.count();
console.log("locator count:", n);
for (let i = 0; i < Math.min(n, 6); i++) {
  const t = await cands.nth(i).textContent().catch(() => "");
  console.log(`  cand[${i}]: ${t?.trim().slice(0, 60)}`);
}
// کلیک روی اولین کارت حاوی «کارشناسان و کارکنان»
const tileCard = page.locator("div,section,a,button").filter({ hasText: "کارشناسان و کارکنان" }).last();
try { await tileCard.click({ timeout: 5000 }); } catch { await cands.first().click({ timeout: 5000 }).catch(() => {}); }
await page.waitForTimeout(6000);
const m4text = await page.evaluate(() => document.body.innerText);
await page.waitForTimeout(4000);

const checks = {
  agentPanel: m4text.includes("بینش‌های ایجنت هوشمند"),
  coverageTable: m4text.includes("پوشش اطلاعات فهرست"),
  totalKpi: m4text.includes("کل کارشناسان و کارکنان"),
  listHeader: m4text.includes("فهرست کارشناسان و کارکنان"),
};
console.log("پنل بینش (باید false):", checks.agentPanel);
console.log("جدول پوشش (باید false):", checks.coverageTable);
console.log("شاخص کل (باید true):", checks.totalKpi);
console.log("فهرست (باید true):", checks.listHeader);
await page.screenshot({ path: "/tmp/render/m4-tile.png" });
await browser.close();
