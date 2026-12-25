/**
 * golden-discovery-probe8.ts — فاز ۸ (عمق کشف طلایی):
 *   · پاسخ کامل customerSummary (نام+موبایل در پاسخ هست؟)
 *   · crm/getRelatedCustomers?estateId=… — مشتریانِ هر آگهی!
 *   · crm/getRelatedEstates?requestId=… — آگهی‌های هر درخواست
 */
const { readMotherSession } = await import("../src/lib/integrations/jahat/session-vault");

const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

async function fetchJson(url: string, headers: Record<string, string>, timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: controller.signal, cache: "no-store" });
    const text = await res.text();
    let parsed: unknown = null;
    try { parsed = JSON.parse(text); } catch { }
    return { status: res.status, body: parsed, text };
  } finally { clearTimeout(timer); }
}

for (const deptKey of ["kalanshahr", "royalmelk"] as const) {
  const base = deptKey === "kalanshahr" ? "https://api.kalanshahr.com" : "https://api.royalmelk.com";
  const sess = await readMotherSession(null, deptKey);
  const bearer = sess?.token ?? sess?.localStorage?.accessToken;
  if (!bearer) continue;
  log(`\n═══════════ ${deptKey} ═══════════`);
  const H = { Authorization: `Bearer ${bearer}` };

  // ۱) پاسخ کامل customerSummary — با userId دارای داده (KSH: 689b8af5)
  const target = deptKey === "kalanshahr" ? "689b8af5-3731-498a-9b9c-5ddc904acbd2" : "ae1a5896-6232-4e4f-b4b7-5972b11957d1";
  const r = await fetchJson(`${base}/api/v1/clientEstateRequest/customerSummary?userId=${target}`, H, 15000);
  log(`customerSummary کامل (userId=${target.slice(0, 8)}…): HTTP ${r.status}`);
  log(r.text.slice(0, 2500));

  // ۲) getRelatedCustomers با estateId
  const rl = await fetchJson(`${base}/api/v1/estate/getList?page=1&limit=5`, H, 20000);
  const j = rl.body as Record<string, unknown> | null;
  const rows = (j ? (Array.isArray(j) ? j : (j.data ?? [])) : []) as Array<Record<string, unknown>>;
  const estateId = rows[0] ? String(rows[0].id) : null;
  if (estateId) {
    const r2 = await fetchJson(`${base}/api/v1/crm/getRelatedCustomers?estateId=${estateId}`, H, 15000);
    log(`\ngetRelatedCustomers estateId=${estateId.slice(0, 8)}…: HTTP ${r2.status}`);
    log(`  ${r2.text.slice(0, 1200)}`);
  }

  // ۳) clientEstateRequest/get با id از customerSummary (برای KSH c2f61c0f…)
  if (deptKey === "kalanshahr") {
    const r3 = await fetchJson(`${base}/api/v1/clientEstateRequest/get?id=c2f61c0f-37da-491f-9c1a-f8e211dccd71`, H, 15000);
    log(`\nclientEstateRequest/get (id از customerSummary): HTTP ${r3.status}`);
    log(`  ${r3.text.slice(0, 1500)}`);
  }
}

const { writeFileSync, mkdirSync } = await import("node:fs");
mkdirSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226", { recursive: true });
writeFileSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226/probe-phase8.log", OUT.join("\n"), "utf8");
log(`\nشاهد: probe-phase8.log`);
