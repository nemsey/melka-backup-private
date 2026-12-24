import { chromium } from "playwright";
const code = String(process.env.MASTER_ACCESS_CODE ?? "80211186");
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 420, height: 900 } })).newPage();
await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60_000 });
await page.waitForTimeout(1200);
await page.locator('input[type="password"]').first().fill(code);
await page.locator("button", { hasText: "ورود به ملکا" }).click();
await page.waitForTimeout(7000);
await page.locator('button[aria-label*="درخواست"]').first().click();
await page.waitForTimeout(16000);
// متن پنل ایجنت
const agentText = await page.evaluate(() => {
  const panels = Array.from(document.querySelectorAll("section, [data-testid]"));
  const t = document.body.innerText;
  return t.slice(0, 1500);
});
console.log("=== M2 body text (1500 chars) ===");
console.log(agentText);
// درخواست API بینش مستقیم
const api = await page.evaluate(async () => {
  const r = await fetch("/api/agent/arm-requests/insight", { credentials: "include" });
  const j = await r.json() as { insights?: Array<{ title: string }> };
  return { status: r.status, titles: j.insights?.map((i) => i.title) ?? [] };
});
console.log("=== agent insight API ===", JSON.stringify(api, null, 1));
await browser.close();
