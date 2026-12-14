/**
 * DIR-DEPT-OWNER-DEEP-001 — پروب ۳: کاوش فراژرف جزئیات آگهی هر سه سامانه
 * هدف: یافتن فیلدهای مالک (نام/موبایل) در پاسخ‌های خام API — آشکار و پنهان
 *   · KSH/RLM (v2): /api/v1/public/estate/search (۱ آگهی) → /api/v1/public/estate/{id}
 *   · AZM (v1):     /api/v1/client/estate/getList (۱ آگهی) → /api/v1/client/estate/get?id=
 * تمام پاسخ خام به‌صورت کامل dump می‌شود تا هیچ فیلد پنهانی از قلم نیفتد.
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

/** چاپ بازگشتی کل ساختار JSON با عمق — هیچ فیلدی گم نمی‌شود */
function dumpKeys(obj: unknown, prefix = "", depth = 0, out: string[] = []): string[] {
  if (depth > 6 || obj === null || obj === undefined) return out;
  if (Array.isArray(obj)) {
    if (obj.length > 0) {
      out.push(`${prefix}[0..${obj.length - 1}] (${obj.length} مورد) — نمونهٔ [0]:`);
      dumpKeys(obj[0], `${prefix}[0]`, depth + 1, out);
    }
    return out;
  }
  if (typeof obj === "object") {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (v === null || v === undefined) {
        out.push(`${prefix}.${k} = null`);
      } else if (typeof v === "object") {
        out.push(`${prefix}.${k} {`);
        dumpKeys(v, `${prefix}.${k}`, depth + 1, out);
      } else {
        const s = String(v);
        out.push(`${prefix}.${k} = ${s.length > 70 ? s.slice(0, 70) + "…" : s}`);
      }
    }
    return out;
  }
  return out;
}

async function probeDept(dept: (typeof DEPTS)[number]) {
  console.log(`\n${"═".repeat(70)}\n▶ ${dept.key} (${dept.apiBase}) — لهجه ${dept.dialect}\n${"═".repeat(70)}`);
  try {
    let firstId: string | null = null;
    if (dept.dialect === "v2-public") {
      const search = (await get(`${dept.apiBase}/api/v1/public/estate/search?page=1&limit=3`)) as {
        data?: Array<{ id: string; estateCode: number | string }>;
      };
      const items = search.data ?? [];
      firstId = items[0]?.id ?? null;
      console.log(`  search: ${items.length} آگهی · id نمونه=${firstId} · estateCode=${items[0]?.estateCode}`);
      if (firstId) {
        console.log(`\n── جزئیات عمومی v2: /api/v1/public/estate/${firstId} ──`);
        const detail = await get(`${dept.apiBase}/api/v1/public/estate/${firstId}`);
        const lines: string[] = [];
        dumpKeys(detail, "$", 0, lines);
        console.log(lines.join("\n"));
      }
    } else {
      const list = (await get(`${dept.apiBase}/api/v1/client/estate/getList?page=1&limit=3`, 30000)) as {
        data?: Array<{ id: string; estateCode: number | string }>;
      };
      const items = list.data ?? [];
      firstId = items[0]?.id ?? null;
      console.log(`  getList: ${items.length} آگهی · id نمونه=${firstId} · estateCode=${items[0]?.estateCode}`);
      if (firstId) {
        console.log(`\n── جزئیات v1: /api/v1/client/estate/get?id=${firstId} ──`);
        const detail = await get(`${dept.apiBase}/api/v1/client/estate/get?id=${firstId}`);
        const lines: string[] = [];
        dumpKeys(detail, "$", 0, lines);
        console.log(lines.join("\n"));
      }
    }
  } catch (e) {
    console.log(`  ❌ ${e instanceof Error ? e.message : String(e)}`);
  }
}

async function main() {
  for (const dept of DEPTS) await probeDept(dept);
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
