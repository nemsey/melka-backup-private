/**
 * DIR-DEPT-OWNER-DEEP-001 — پروب ۵: شکار توکن‌های سایت در باندل JS عمومی + صفحهٔ آگهی SSR
 * سه سایت: kalanshahr.com · royalmelk.com · azarmelk.com
 * جست‌وجو: X-Site-Token · siteToken · NEXT_PUBLIC · token در HTML/JS
 */
const SITES = [
  { key: "KSH", web: "https://kalanshahr.com", api: "https://api.kalanshahr.com" },
  { key: "RLM", web: "https://royalmelk.com", api: "https://api.royalmelk.com" },
  { key: "AZM", web: "https://azarmelk.com", api: "https://api.azarmelk.com" },
];

async function getText(url: string, timeoutMs = 25000): Promise<{ ok: boolean; status: number; body: string; contentType: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    return { ok: res.ok, status: res.status, body: await res.text(), contentType: res.headers.get("content-type") ?? "" };
  } catch (e) {
    return { ok: false, status: 0, body: String(e), contentType: "" };
  } finally {
    clearTimeout(timer);
  }
}

const TOKEN_PATTERNS: Array<[string, RegExp]> = [
  ["site-token", /x-site-token['"`:\s]*([A-Za-z0-9_\-\.=]{20,120})?/gi],
  ["siteToken", /siteToken['"`\s:=]+['"`]([A-Za-z0-9_\-\.]{8,120})['"`]/gi],
  ["NEXT_PUBLIC*TOKEN", /NEXT_PUBLIC_[A-Z_]*TOKEN['"`\s:=]+['"`]([A-Za-z0-9_\-\.]{8,120})['"`]/gi],
  ["authorization raw", /['"`]authorization['"`]\s*:\s*['"`]([A-Za-z0-9_\-\.\+\/=]{10,200})['"`]/gi],
  ["bearer", /[Bb]earer\s+([A-Za-z0-9_\-\.\+\/=]{20,500})/g],
  ["apiBase", /https:\/\/api\.[a-z]+\.com/g],
  ["account endpoint", /['"`]\/api\/v1\/[a-z\/\-{}]+['"`]/g],
];

async function main() {
  for (const site of SITES) {
    console.log(`\n${"═".repeat(70)}\n▶ ${site.key} — ${site.web}\n${"═".repeat(70)}`);
    // ۱) صفحهٔ اصلی
    const home = await getText(`${site.web}/`);
    console.log(`  خانه: HTTP ${home.status} · ${home.body.length} bytes · ${home.contentType.split(";")[0]}`);
    // یافتن چانک‌های JS
    const chunks = [...home.body.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]).slice(0, 12);
    console.log(`  چانک‌های JS صف: ${chunks.length}`);
    // جست‌وجوی الگوها در HTML خانه
    for (const [name, re] of TOKEN_PATTERNS) {
      const hits = [...home.body.matchAll(re)].slice(0, 5).map((m) => m[0].slice(0, 90));
      if (hits.length > 0) console.log(`  🔎 ${name} در HTML خانه: ${hits.join(" | ")}`);
    }
    // ۲) صفحهٔ آگهی (نمونهٔ UUID از API)
    try {
      const apiRes = await fetch(`${site.api}/api/v1/public/estate/search?page=1&limit=1`);
      if (apiRes.ok) {
        const env = (await apiRes.json()) as { data?: Array<{ id: string }> };
        const uuid = env.data?.[0]?.id;
        if (uuid) {
          const page = await getText(`${site.web}/listings/${uuid}`);
          console.log(`  صفحهٔ آگهی /listings/${uuid}: HTTP ${page.status} · ${page.body.length} bytes`);
          for (const [name, re] of TOKEN_PATTERNS) {
            const hits = [...page.body.matchAll(re)].slice(0, 5).map((m) => m[0].slice(0, 90));
            if (hits.length > 0) console.log(`  🔎 ${name} در صفحهٔ آگهی: ${hits.join(" | ")}`);
          }
        }
      }
    } catch (e) {
      console.log(`  ⚠️ خطای صفحهٔ آگهی: ${String(e).slice(0, 80)}`);
    }
    // ۳) تحلیل ۸ چانک JS نخست
    for (const chunk of chunks.slice(0, 8)) {
      const url = chunk.startsWith("http") ? chunk : `${site.web}${chunk.startsWith("/") ? "" : "/"}${chunk}`;
      const js = await getText(url);
      if (!js.ok) continue;
      for (const [name, re] of TOKEN_PATTERNS) {
        const hits = [...js.body.matchAll(re)].slice(0, 4).map((m) => m[0].slice(0, 100));
        if (hits.length > 0) console.log(`  📦 ${chunk.split("/").pop()}: ${name} → ${hits.join(" | ")}`);
      }
    }
  }
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
