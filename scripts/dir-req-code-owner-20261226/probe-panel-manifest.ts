#!/usr/bin/env bun
/** مانیفست بیلد پنل v2 — صفحه‌های estates/owners و فیلدهای مالک در چانک‌های لِیزی */
const base = "https://panel.kalanshahr.com";
const html = await (await fetch(base + "/dashboard", { cache: "no-store" })).text();
// buildId از اسکریپت‌های بارگذاری‌شده
const buildIdM = html.match(/\/_next\/static\/([a-zA-Z0-9_-]{21})\//);
console.log("buildId:", buildIdM?.[1] ?? "NOT-FOUND");
if (!buildIdM) process.exit(0);
const bm = await (await fetch(`${base}/_next/static/${buildIdM[1]}/_buildManifest.js`, { cache: "no-store" })).text();
// مسیرها → چانک‌ها
const routes: Array<[string, string[]]> = [];
for (const m of bm.matchAll(/"([^"]+)":\s*\[([^\]]*)\]/g)) {
  const route = m[1];
  const chunks = [...m[2].matchAll(/"static\/chunks\/([^"]+)"/g)].map((x) => x[1]);
  if (route.startsWith("/") || route === "pages") routes.push([route, chunks]);
}
console.log("routes:", routes.length);
const interesting = routes.filter(([r]) => /estate|owner|customer|request|file/i.test(r));
for (const [r, chunks] of interesting) console.log(`  ${r} → ${chunks.join(", ")}`);

// چانک‌های مرتبط با estates/owners — واکشی و تحلیل فیلدها
const seen = new Set<string>();
for (const [r, chunks] of interesting) {
  for (const c of chunks) {
    if (seen.has(c)) continue;
    seen.add(c);
    try {
      const code = await (await fetch(`${base}/_next/static/chunks/${c}`, { cache: "no-store" })).text();
      const ownerFields = new Set<string>();
      for (const m of code.matchAll(/(?:owner|Owner)([A-Z][a-zA-Z]{2,24})/g)) ownerFields.add(m[0]);
      const phoneRefs = [...code.matchAll(/.{60}phoneNumber.{120}/g)].slice(0, 3).map((m) => m[0].replace(/\s+/g, " "));
      const faOwner = code.includes("مالک") ? "دارای واژهٔ «مالک»" : "";
      console.log(`\n── ${r} · ${c} (${(code.length / 1024).toFixed(0)}KB) ${faOwner}`);
      if (ownerFields.size > 0) console.log("   ownerFields:", [...ownerFields].slice(0, 18).join(" · "));
      for (const p of phoneRefs) console.log("   phone-ctx:", p.slice(0, 190));
    } catch {}
  }
}
