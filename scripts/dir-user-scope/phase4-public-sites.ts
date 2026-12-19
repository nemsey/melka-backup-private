/**
 * DIR-USER-SCOPE-EXTRACTION · فاز ۴ (P1) — APIهای عمومی و سایت‌های وب
 * ---------------------------------------------------------------------------
 * «برای هر سه سایت عمومی، صفحات آگهی‌ها را باز کن؛ از تگ __NEXT_DATA__ داده‌های
 * ساختاریافته را استخراج کن؛ هرگونه فیلد تماس را در داده‌های صفحه جستجو کن.»
 * + آزمون فرق‌گذار: پاسخ اندپوینت‌های عمومی آگهی، بی‌هویت در برابر با-توکن.
 * خروجی: download/DIR-USER-SCOPE-EXTRACTION/phase4-public-sites.json
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

async function get(url: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: controller.signal, cache: "no-store" });
    return { status: res.status, body: (await res.text()).slice(0, 250_000) };
  } catch (err) {
    return { status: 0, body: `NETWORK ${err instanceof Error ? err.message : ""}` };
  } finally {
    clearTimeout(timer);
  }
}

function scanContact(body: string): string[] {
  const hits = new Set<string>();
  for (const re of [
    /"(ownerName|ownerMobile|ownerPhone|owner)"\s*:/i,
    /"(customerName|customerMobile|requesterName)"/i,
    /"phoneNumber"\s*:\s*"09\d{9}"/,
    /"mobile"\s*:\s*"09\d{9}"/,
  ]) {
    const m = body.match(re);
    if (m) hits.add(m[0].slice(0, 40));
  }
  return [...hits];
}

const out: Record<string, unknown> = {
  directive: "DIR-USER-SCOPE-EXTRACTION · فاز ۴ — APIهای عمومی و سایت‌های وب (P1)",
  at: new Date().toISOString(),
  sites: [] as unknown[],
  apiDiff: [] as unknown[],
};

/* ─── ۱) صفحات عمومی سایت‌ها: __NEXT_DATA__ + فیلد تماس ─── */
for (const [name, url] of [
  ["kalanshahr", "https://kalanshahr.com/listings"],
  ["royalmelk", "https://royalmelk.com/listings"],
  ["azarmelk", "https://azarmelk.com/estates"],
] as const) {
  const page = await get(url, { Accept: "text/html,application/xhtml+xml" });
  const hasNext = page.body.includes("__NEXT_DATA__");
  const contact = scanContact(page.body);
  const nextData = hasNext ? (page.body.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? "") : "";
  const nextContact = scanContact(nextData);
  (out.sites as unknown[]).push({
    site: name,
    url,
    status: page.status,
    hasNextData: hasNext,
    nextDataSize: nextData.length,
    contactFieldsInHtml: contact,
    contactFieldsInNextData: nextContact,
    verdict: nextContact.length > 0 ? "دادهٔ تماس در __NEXT_DATA__ یافت شد" : "فیلد تماس مالک/متقاضی در صفحهٔ عمومی نیست (فقط دادهٔ عمومی آگهی/مشاور)",
  });
  console.log(`${name}: status=${page.status} __NEXT_DATA__=${hasNext} nextDataSize=${nextData.length} contact=${contact.length + nextContact.length}`);
}

/* ─── ۲) آزمون فرق‌گذار API آگهی: بی‌هویت در برابر با-توکن (فرضیهٔ شورا) ─── */
const azmSession = await readMotherSession(null, "azarmelk").catch(() => null);
const azmToken = azmSession?.token ?? "";
const azmH = azmToken ? { Authorization: `Bearer ${azmToken}`, "X-Site-Token": azmToken } : {};

// نمونهٔ آگهی واقعی از فهرست عمومی
const listAnon = await get("https://api.azarmelk.com/api/v1/client/estate/getList?page=1&limit=3");
let sampleId = "";
let sampleCode = "";
try {
  const j = JSON.parse(listAnon.body) as { data?: Array<{ id?: string; estateCode?: number | string }> };
  sampleId = String(j.data?.[0]?.id ?? "");
  sampleCode = String(j.data?.[0]?.estateCode ?? "");
} catch { /* empty */ }

// الف) ردیف فهرست بی‌هویت در برابر با-توکن — کلیدها diff
const listAuth = await get("https://api.azarmelk.com/api/v1/client/estate/getList?page=1&limit=3", azmH);
const keysOf = (b: string): string[] => {
  try {
    const j = JSON.parse(b) as { data?: unknown[] };
    const first = Array.isArray(j.data) && j.data[0] && typeof j.data[0] === "object" ? (j.data[0] as Record<string, unknown>) : null;
    return first ? Object.keys(first) : [];
  } catch { return []; }
};
const keysAnon = keysOf(listAnon.body);
const keysAuth = keysOf(listAuth.body);
const extraWithToken = keysAuth.filter((k) => !keysAnon.includes(k));

// ب) جزئیات یک آگهی: بی‌هویت در برابر با-توکن — فیلد owners (خوانندهٔ مالک)
if (sampleId) {
  for (const [label, headers] of [["anon", {}], ["with-token", azmH]] as const) {
    const detail = await get(`https://api.azarmelk.com/api/v1/client/estate/get?id=${sampleId}`, headers);
    let ownersShape = "(absent)";
    try {
      const j = JSON.parse(detail.body) as { data?: { owners?: unknown } };
      if (j.data?.owners) {
        const o = j.data.owners;
        ownersShape = Array.isArray(o)
          ? `array[${o.length}] ${o.length > 0 ? Object.keys((o as Record<string, unknown>[])[0]).join(",") : ""}`
          : `object{${Object.keys(o).join(",")}}`;
      }
    } catch { ownersShape = "(unparseable)"; }
    (out.apiDiff as unknown[]).push({
      test: `client/estate/get (${label})`,
      estate: `id=${sampleId.slice(0, 8)}… code=${sampleCode}`,
      status: detail.status,
      ownersField: ownersShape,
      contactFields: scanContact(detail.body),
    });
    console.log(`estate/get ${label}: ${detail.status} owners=${ownersShape}`);
  }
  (out.apiDiff as unknown[]).push({
    test: "client/estate/getList rows: anon vs with-token keys",
    anonKeys: keysAnon.length,
    withTokenKeys: keysAuth.length,
    extraFieldsWithToken: extraWithToken,
    verdict: extraWithToken.length > 0 ? "توکن فیلد بیشتری می‌آورد" : "پاسخ یکسان — توکن چیزی به فهرست عمومی نمی‌افزاید",
  });
  console.log(`list rows keys: anon=${keysAnon.length} auth=${keysAuth.length} extra=[${extraWithToken.join(",")}]`);
}

await Bun.write("download/DIR-USER-SCOPE-EXTRACTION/phase4-public-sites.json", JSON.stringify(out, null, 2));
console.log("written: download/DIR-USER-SCOPE-EXTRACTION/phase4-public-sites.json");
process.exit(0);
