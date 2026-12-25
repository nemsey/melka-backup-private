#!/usr/bin/env bun
/**
 * DIR-KSH-RLM-AZM-MIRROR-001 · فاز ۱ · مسیر E — کاوش پنل تحت Playwright
 * ----------------------------------------------------------------------------
 * تزریق سشن خزانه به Chromium → ناوبری صفحات پنل → رهگیری «تمام» XHRهای /api/
 * کشف اندپوینت‌هایی که پنل واقعاً صدا می‌زند (شاید در Swagger نباشند) + شاهد بصری.
 * Stealth (قانون ۱۳): بین صفحات ۱.۵ث · AuditLog در پایان (دسته‌ای — ضد قفل DB).
 */
import { chromium } from "playwright";
import { Database } from "bun:sqlite";
import { createDecipheriv, createHash } from "node:crypto";
import { writeFileSync, mkdirSync } from "fs";
import { randomUUID } from "crypto";

const REPO = "/home/z/my-project";
const OUT_DIR = `${REPO}/download/DIR-KSH-RLM-AZM-MIRROR-001`;
mkdirSync(OUT_DIR, { recursive: true });
const SHOT_DIR = `${OUT_DIR}/phase1-panel-shots`;
mkdirSync(SHOT_DIR, { recursive: true });

function vault(dept: string) {
  const db = new Database(`${REPO}/db/custom.db`, { readonly: true });
  const row = db.query("SELECT payloadEnc FROM DepartmentSession WHERE department = ?").get(dept) as any;
  db.close();
  const key = createHash("sha256").update("arm-token-enc:" + process.env.MELK_TOKEN_KEY).digest();
  const buf = Buffer.from(row.payloadEnc, "base64");
  const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const PANELS = [
  { dept: "kalanshahr", base: "https://panel.kalanshahr.com", fa: "KSH" },
  { dept: "royalmelk", base: "https://panel.royalmelk.com", fa: "RLM" },
];

// صفحات پنل برای ناوبری (کشف ناوبری پنل + مسیرهای مستند قبلی)
const PAGES = ["/", "/dashboard", "/requests", "/estates", "/files", "/customers", "/owners", "/settings"];

type Hit = { page: string; method: string; url: string; status: number; rows: number | string; keys?: string; ms: number };

async function explorePanel(panel: typeof PANELS[number], browser: any, report: any[]) {
  const material = vault(panel.dept);
  const hits: Hit[] = [];
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: "fa-IR" });

  // کوکی‌های خزانه (دامنهٔ پنل)
  for (const c of material.cookies ?? []) {
    await ctx.addCookies([{ name: c.name, value: c.value, domain: c.domain, path: c.path || "/", httpOnly: Boolean(c.httpOnly), secure: true, sameSite: "Lax" as any }]);
  }

  const page = await ctx.newPage();

  // تزریق localStorage پیش از هر ناوبری
  await page.addInitScript((ls: Record<string, string>) => {
    for (const [k, v] of Object.entries(ls)) { try { localStorage.setItem(k, v); } catch { /* ignore */ } }
  }, material.localStorage ?? {});

  // رهگیری تمام پاسخ‌های /api/
  page.on("response", async (res: any) => {
    const url = res.url();
    if (!url.includes("/api/")) return;
    const hit: Hit = { page: page.url().replace(panel.base, "") || "/", method: res.request().method(), url: url.replace(panel.base, ""), status: res.status(), rows: "?", ms: 0 };
    try {
      if (res.status() === 200 && (res.headers()["content-type"] ?? "").includes("json")) {
        const body = await res.json().catch(() => null);
        const data = body?.data ?? body;
        if (Array.isArray(data)) {
          hit.rows = data.length;
          if (data.length) hit.keys = Object.keys(data[0]).slice(0, 12).join(",");
        } else if (data && typeof data === "object") {
          hit.rows = "obj";
          hit.keys = Object.keys(data).slice(0, 12).join(",");
        } else hit.rows = 0;
      }
    } catch { /* body در دسترس نیست */ }
    hits.push(hit);
    const interesting = hit.status === 200 && hit.rows !== 0 && hit.rows !== "?";
    console.log(`  [${hit.status}] ${hit.method} ${hit.url.slice(0, 90)}${typeof hit.rows === "number" ? ` rows=${hit.rows}` : ` rows=${hit.rows}`}${hit.keys ? ` keys=${hit.keys.slice(0, 80)}` : ""}${interesting ? " ★" : ""}`);
  });

  for (const p of PAGES) {
    try {
      const resp = await page.goto(panel.base + p, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
      await sleep(1500);
      const finalUrl = page.url().replace(panel.base, "");
      const status = resp?.status() ?? "?";
      console.log(`  → ${p} (http=${status}${finalUrl !== p ? ` → redirect=${finalUrl}` : ""})`);
      // اسکرین‌شات شاهد (فقط صفحهٔ کلیدی)
      if (p === "/" || p === "/dashboard" || p === "/requests" || p === "/estates") {
        await page.screenshot({ path: `${SHOT_DIR}/${panel.fa}-${p.replace(/\//g, "_") || "root"}.png` }).catch(() => {});
      }
    } catch (e) {
      console.log(`  → ${p} ERR ${(e as Error).message.split("\n")[0].slice(0, 60)}`);
    }
    await sleep(1500);
  }

  // فهرست ناوبری پنل از DOM (لینک‌های داخلی)
  try {
    const navLinks = await page.evaluate(() =>
      Array.from(document.querySelectorAll("a[href]")).map((a) => (a as HTMLAnchorElement).getAttribute("href")).filter((h): h is string => Boolean(h && h.startsWith("/"))).slice(0, 30)
    );
    report.push({ panel: panel.fa, navLinks });
  } catch { /* ignore */ }

  await ctx.close();
  return hits;
}

const browser = await chromium.launch({ headless: true });
const all: Record<string, Hit[]> = {};
for (const panel of PANELS) {
  console.log(`\n═══ پنل ${panel.fa} (${panel.base}) ═══`);
  const nav: any[] = [];
  all[panel.fa] = await explorePanel(panel, browser, nav);
  if (nav.length) console.log(`  nav: ${JSON.stringify(nav[0].navLinks.slice(0, 15))}`);
}
await browser.close();

// خلاصهٔ یافته‌ها: اندپوینت‌های داده‌دار یکتا
const uniq = new Map<string, { depts: string[]; statuses: number[]; bestRows: number | string; keys?: string }>();
for (const [fa, hits] of Object.entries(all)) {
  for (const h of hits) {
    const k = `${h.method} ${h.url.split("?")[0]}`;
    const e = uniq.get(k) ?? { depts: [], statuses: [], bestRows: 0, keys: h.keys };
    if (!e.depts.includes(fa)) e.depts.push(fa);
    if (!e.statuses.includes(h.status)) e.statuses.push(h.status);
    if (typeof h.rows === "number" && typeof e.bestRows === "number" && h.rows > e.bestRows) e.bestRows = h.rows;
    if (!e.keys && h.keys) e.keys = h.keys;
    uniq.set(k, e);
  }
}
console.log(`\n═══ اندپوینت‌های یکتای پنل (${uniq.size}) ═══`);
const endpointList = [...uniq.entries()].map(([k, v]) => ({ endpoint: k, depts: v.depts, statuses: v.statuses, bestRows: v.bestRows, keys: v.keys }))
  .sort((a, b) => (b.statuses.includes(200) ? 1 : 0) - (a.statuses.includes(200) ? 1 : 0));
for (const e of endpointList) console.log(`  ${e.statuses.join("/")} ${e.endpoint} ${e.depts.join("+")} rows=${e.bestRows} ${e.keys?.slice(0, 60) ?? ""}`);

writeFileSync(`${OUT_DIR}/phase1-panel-intercept.json`, JSON.stringify({ at: new Date().toISOString(), all, endpoints: endpointList }, null, 2));

// AuditLog دسته‌ای (ضد قفل)
try {
  const db = new Database(`${REPO}/db/custom.db`);
  db.exec("PRAGMA busy_timeout = 8000");
  const ins = db.prepare("INSERT INTO AuditLog (id, action, actor, detail, createdAt, operation, entityType, recordCount, accessScope, tenantId) VALUES (?,?,?,?,?,?,?,?,?,?)");
  for (const [fa, hits] of Object.entries(all)) {
    for (const h of hits) {
      ins.run(randomUUID(), "MIRROR_001_P1_E", "glm", JSON.stringify({ dept: fa, page: h.page, endpoint: h.url.split("?")[0], status: h.status, rows: h.rows }), Date.now(), "phase1-panel", "endpoint", 1, "OWNER", "melk-tabriz");
    }
  }
  db.close();
} catch (e) { console.log("AuditLog (best-effort):", (e as Error).message.slice(0, 60)); }

console.log(`\nشاهد: ${OUT_DIR}/phase1-panel-intercept.json + اسکرین‌شات‌ها: ${SHOT_DIR}`);
