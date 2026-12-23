import { chromium } from "playwright";
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 420, height: 840 } });
await p.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
const res = await p.evaluate(() => {
  const html = document.documentElement;
  html.classList.add("dark");
  const cs = getComputedStyle(html);
  return {
    classAfter: html.className,
    bg: cs.backgroundColor,
    varBg: cs.getPropertyValue("--background").trim().slice(0, 40),
    colorScheme: cs.colorScheme,
  };
});
console.log(JSON.stringify(res, null, 1));
await p.screenshot({ path: "/tmp/render/dark-debug.png" });
await browser.close();
