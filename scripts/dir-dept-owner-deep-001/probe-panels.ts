/**
 * DIR-DEPT-OWNER-DEEP-001 — پروب ۹: نقشهٔ کامل اندپوینت‌های پنل کاربری KSH/RLM + فیلد properties آذرملک
 * A) صفحهٔ user-panel هر سایت → چانک‌های JS → تمام فراخوانی‌های account/*
 * B) فیلد properties آذرملک در ۱۲ آگهی (بدون برش پاسخ)
 */
const UA = { Accept: "application/json" };

async function getText(url: string, timeoutMs = 25000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store", headers: UA });
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function getJson(url: string, timeoutMs = 30000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store", headers: UA });
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function analyzeSite(key: string, web: string) {
  console.log(`\n${"═".repeat(60)}\n▶ ${key} — ${web}\n${"═".repeat(60)}`);
  // صفحهٔ پنل کاربری
  for (const path of ["/user-panel", "/user-panel/login", "/panel", "/login"]) {
    try {
      const html = await getText(`${web}${path}`);
      if (html.length < 100) continue;
      // چانک‌های این صفحه
      const chunks = [...html.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]);
      const accountCalls = new Set<string>();
      const endpoints = new Set<string>();
      for (const c of chunks.slice(0, 15)) {
        const url = c.startsWith("http") ? c : `${web}${c.startsWith("/") ? "" : "/"}${c}`;
        try {
          const js = await getText(url);
          // فراخوانی‌های account/<name>
          for (const m of js.matchAll(/["'`](?:estate|request|owner|user|account)[A-Za-z/]{0,40}["'`]\s*[,:]/g)) {
            const v = m[0].replace(/["'`:,]/g, "").trim();
            if (v.length > 2) accountCalls.add(v);
          }
          // مسیرهای کامل API
          for (const m of js.matchAll(/["'`](\/api\/v[12]\/[a-zA-Z0-9/_\-{}]+)["'`]/g)) endpoints.add(m[1]);
          // متد فراخوانی account: concat(e) — رشته‌های پاس‌شده
          for (const m of js.matchAll(/accountRequest\(\s*["'`]([a-zA-Z/_\-]+)["'`]/g)) accountCalls.add(`account:${m[1]}`);
        } catch {
          /* چانک بعدی */
        }
      }
      if (endpoints.size > 0 || accountCalls.size > 0) {
        console.log(`  صفحهٔ ${path} → ${chunks.length} چانک:`);
        for (const e of [...endpoints].sort()) console.log(`    · ${e}`);
        if (accountCalls.size > 0) console.log(`  نام‌های account/*: ${[...accountCalls].sort().join(" · ")}`);
        return;
      }
    } catch {
      /* مسیر بعدی */
    }
  }
  console.log("  صفحهٔ پنل یافت نشد");
}

async function azmProperties() {
  console.log(`\n${"═".repeat(60)}\n▶ AZM — فیلد properties در ۱۲ آگهی\n${"═".repeat(60)}`);
  const list = (await getJson(`${"https://api.azarmelk.com"}/api/v1/client/estate/getList?page=1&limit=12`, 40000)) as {
    data?: Array<{ id: string; estateCode: number }>;
  };
  const items = list.data ?? [];
  let withProps = 0;
  for (const it of items) {
    const det = (await getJson(`https://api.azarmelk.com/api/v1/client/estate/get?id=${it.id}`)) as {
      data?: { properties?: unknown; findBy?: string };
    };
    const props = det.data?.properties;
    const has = props !== null && props !== undefined && typeof props === "object" && Object.keys(props as object).length > 0;
    if (has) {
      withProps += 1;
      console.log(`  · AZM-${it.estateCode} (${det.data?.findBy}): properties=${JSON.stringify(props).slice(0, 250)}`);
    }
    await new Promise((r) => setTimeout(r, 180));
  }
  console.log(`  ← ${withProps} از ${items.length} آگهی properties پُر داشت`);
}

async function main() {
  await analyzeSite("KSH", "https://kalanshahr.com");
  await analyzeSite("RLM", "https://royalmelk.com");
  await azmProperties();
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
