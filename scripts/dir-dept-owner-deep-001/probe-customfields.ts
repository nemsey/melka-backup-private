/**
 * DIR-DEPT-OWNER-DEEP-001 — پروب ۴: کاوش کامل customFields (v2) و فیلدهای پنهان v1
 * تمام ۱۶ customField هر آگهی نمونه + جست‌وجوی الگوی «مالک/تماس/تلفن» در کل پاسخ
 */
const DEPTS = [
  { key: "KSH", apiBase: "https://api.kalanshahr.com", dialect: "v2-public" as const },
  { key: "RLM", apiBase: "https://api.royalmelk.com", dialect: "v2-public" as const },
  { key: "AZM", apiBase: "https://api.azarmelk.com", dialect: "v1-client" as const },
];

async function get(url: string, timeoutMs = 20000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store", headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** جست‌وجوی بازگشتی کل پاسخ برای کلید/مقدار حاوی الگوهای مالک */
function huntOwnerTerms(obj: unknown, path: string, hits: string[]) {
  const TERMS = [/مالک/i, /owner/i, /mobile/i, /موبایل/i, /تلفن/i, /phone/i, /تماس/i, /tel/i, /contact/i, /همراه/i];
  if (obj === null || obj === undefined) return;
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => huntOwnerTerms(v, `${path}[${i}]`, hits));
    return;
  }
  if (typeof obj === "object") {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (TERMS.some((t) => t.test(k))) {
        hits.push(`${path}.${k} = ${JSON.stringify(v)?.slice(0, 100)}`);
      }
      huntOwnerTerms(v, `${path}.${k}`, hits);
    }
    return;
  }
}

async function main() {
  for (const dept of DEPTS) {
    console.log(`\n${"═".repeat(70)}\n▶ ${dept.key}\n${"═".repeat(70)}`);
    try {
      if (dept.dialect === "v2-public") {
        const search = (await get(`${dept.apiBase}/api/v1/public/estate/search?page=1&limit=5`)) as {
          data?: Array<{ id: string; estateCode: number | string }>;
        };
        const items = search.data ?? [];
        // دو آگهی نمونه — تمام customFields
        for (const item of items.slice(0, 2)) {
          console.log(`\n── ${dept.key} آگهی ${item.estateCode} (${item.id}) ──`);
          const detail = (await get(`${dept.apiBase}/api/v1/public/estate/${item.id}`)) as {
            data?: { customFields?: Array<{ value?: unknown; property?: { name?: string; key?: string; type?: string } }> };
          };
          const cfs = detail.data?.customFields ?? [];
          console.log(`  customFields (${cfs.length}):`);
          for (const cf of cfs) {
            console.log(`    · ${cf.property?.name ?? "?"} [key=${cf.property?.key ?? "?"} type=${cf.property?.type ?? "?"}] = ${JSON.stringify(cf.value)?.slice(0, 80)}`);
          }
          const hits: string[] = [];
          huntOwnerTerms(detail, "$", hits);
          console.log(`  🔎 شکار الگوی مالک/تماس در کل پاسخ: ${hits.length ? "" : "هیچ"}`);
          for (const h of hits.slice(0, 20)) console.log(`    ‣ ${h}`);
        }
      } else {
        const list = (await get(`${dept.apiBase}/api/v1/client/estate/getList?page=1&limit=5`, 30000)) as {
          data?: Array<{ id: string; estateCode: number | string }>;
        };
        const items = list.data ?? [];
        for (const item of items.slice(0, 2)) {
          console.log(`\n── ${dept.key} آگهی ${item.estateCode} (${item.id}) ──`);
          const detail = (await get(`${dept.apiBase}/api/v1/client/estate/get?id=${item.id}`)) as { data?: Record<string, unknown> };
          const d = detail.data ?? {};
          console.log(`  تمام کلیدهای سطح-۱ پاسخ:`);
          for (const [k, v] of Object.entries(d)) {
            const s = v === null ? "null" : typeof v === "object" ? JSON.stringify(v) : String(v);
            console.log(`    · ${k} = ${s.length > 90 ? s.slice(0, 90) + "…" : s}`);
          }
          const hits: string[] = [];
          huntOwnerTerms(detail, "$", hits);
          console.log(`  🔎 شکار الگوی مالک/تماس در کل پاسخ: ${hits.length ? "" : "هیچ"}`);
          for (const h of hits.slice(0, 20)) console.log(`    ‣ ${h}`);
        }
      }
    } catch (e) {
      console.log(`  ❌ ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
