/**
 * DIR-DEPT-OWNER-DEEP-001 — پروب ۶: تحلیل عمیق باندل‌های JS — تمام اندپوینت‌ها + نحوهٔ احراز
 */
const CHUNKS = [
  { key: "KSH", url: "https://kalanshahr.com/_next/static/chunks/896-c6d35a7ea7e55c98.js" },
  { key: "KSH-layout", url: "https://kalanshahr.com/_next/static/chunks/layout-f59369ada106b71b.js" },
  { key: "RLM", url: "https://royalmelk.com/_next/static/chunks/layout-c75670a91758431f.js" },
  { key: "RLM-layout", url: "https://royalmelk.com/_next/static/chunks/layout-12b86c678961ceb2.js" },
  { key: "AZM", url: "https://azarmelk.com/_next/static/chunks/8149-2a3e45555cd573a2.js" },
];

async function main() {
  for (const c of CHUNKS) {
    const res = await fetch(c.url, { cache: "no-store" });
    if (!res.ok) {
      console.log(`▶ ${c.key}: HTTP ${res.status}`);
      continue;
    }
    const js = await res.text();
    console.log(`\n${"═".repeat(70)}\n▶ ${c.key} · ${js.length} bytes\n${"═".repeat(70)}`);
    // تمام اندپوینت‌های API
    const eps = new Set<string>();
    for (const m of js.matchAll(/['"`](\/api\/v1\/[a-zA-Z0-9\/\-_{}$]+)['"`]/g)) eps.add(m[1]);
    console.log("  اندپوینت‌ها:");
    for (const e of [...eps].sort()) console.log(`    · ${e}`);
    // نحوهٔ ست‌کردن X-Site-Token
    for (const m of js.matchAll(/.{140}[Xx]-[Ss]ite-[Tt]oken.{140}/g)) {
      console.log(`  📌 بافت X-Site-Token: …${m[0]}…`);
    }
    // نحوهٔ ست‌کردن authorization
    for (const m of js.matchAll(/.{100}authorization.{100}/g)) {
      const s = m[0].replace(/\s+/g, " ");
      console.log(`  📌 بافت authorization: …${s}…`);
    }
    // localStorage keys
    const lsKeys = new Set<string>();
    for (const m of js.matchAll(/localStorage\.(?:getItem|setItem)\(['"`]([^'"`]+)['"`]/g)) lsKeys.add(m[1]);
    if (lsKeys.size > 0) console.log(`  کلیدهای localStorage: ${[...lsKeys].join(" · ")}`);
    // فیلدهای نام/موبایل مالک (owner)
    for (const m of js.matchAll(/.{80}owner(?:Name|Mobile|Phone|Info).{80}/g)) {
      console.log(`  🔎 owner field: …${m[0].replace(/\s+/g, " ")}…`);
    }
  }
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
