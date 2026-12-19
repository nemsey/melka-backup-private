/**
 * گام دوم — شکار باندل پنل‌های KSH/RLM برای مسیرهای واقعی صفحات درخواست:
 * اگر صفحهٔ فهرست درخواست‌ها در پنل باشد، با سشن مالک باز می‌شود.
 */
const PANELS = [
  { key: "kalanshahr", base: "https://panel.kalanshahr.com" },
  { key: "royalmelk", base: "https://panel.royalmelk.com" },
] as const;
const OUT = "scripts/dir-mkt-expand-002/step2-panel-routes.json";

async function main(): Promise<void> {
  const all: Array<{ panel: string; routes: string[] }> = [];
  for (const { key, base } of PANELS) {
    const routes = new Set<string>();
    // HTML داشبورد (پشت احراز لازم نیست برای یافتن چانک‌ها — صفحهٔ ورود همان بیلد است)
    for (const path of ["/login", "/dashboard"]) {
      const html = await fetch(`${base}${path}`, { redirect: "follow", signal: AbortSignal.timeout(20_000) })
        .then((r) => r.text()).catch(() => "");
      const chunks = [...html.matchAll(/\/_next\/static\/[^"']+\.js/g)].map((m) => m[0]);
      for (const chunk of [...new Set(chunks)].slice(0, 25)) {
        const js = await fetch(`${base}${chunk}`, { signal: AbortSignal.timeout(15_000) }).then((r) => r.text()).catch(() => "");
        // الگوهای مسیر Next.js — href:"/..." یا router.push("/...")
        for (const m of js.matchAll(/["'`](\/[a-zA-Z][a-zA-Z0-9\-_/{}.]{2,40})["'`]/g)) {
          const r = m[1];
          if (/login|dashboard|me$/.test(r)) continue;
          if (/request|client|buyer|customer|file|lead|deal|potenti|estate|archive|report|agenda|task/i.test(r)) routes.add(r);
        }
      }
    }
    const list = [...routes].sort();
    all.push({ panel: key, routes: list });
    console.log(`\n[${key}] ${list.length} مسیر کاندید:`);
    for (const r of list.slice(0, 40)) console.log("  ", r);
  }
  const { writeFileSync } = await import("node:fs");
  writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), all }, null, 2), "utf8");
  console.log("\nsaved →", OUT);
}
main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
