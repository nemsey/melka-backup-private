/**
 * golden-discovery-probe4.ts — فاز ۴: کاوش CRM پنل (people/sellerBoard/buyerBoard/
 * visits/leads/customerList) — شکار رجیستری مالک/متقاضی با نام+موبایل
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

function summarizeRows(label: string, r: { status: number; body: unknown; text: string }) {
  const j = r.body as Record<string, unknown> | null;
  const rows = j ? (Array.isArray(j) ? j : (j.data ?? [])) as Array<Record<string, unknown>> : [];
  log(`  ${label}: HTTP ${r.status} rows=${rows.length}${j?.meta ? " meta=" + JSON.stringify(j.meta) : ""}`);
  if (rows.length > 0) {
    log(`    کلیدها: ${Object.keys(rows[0]).join(", ")}`);
    log(`    ردیف اول: ${JSON.stringify(rows[0]).slice(0, 800)}`);
  } else if (r.status === 200) {
    log(`    بدنه: ${r.text.slice(0, 200)}`);
  } else {
    log(`    ${r.text.slice(0, 120)}`);
  }
  return rows;
}

for (const deptKey of ["kalanshahr", "royalmelk"] as const) {
  const base = deptKey === "kalanshahr" ? "https://api.kalanshahr.com" : "https://api.royalmelk.com";
  const sess = await readMotherSession(null, deptKey);
  const bearer = sess?.token ?? sess?.localStorage?.accessToken;
  if (!bearer) continue;
  log(`\n═══════════ ${deptKey} ═══════════`);
  const H = { Authorization: `Bearer ${bearer}` };

  // ۱) user/getUser — چه برمی‌گرداند؟
  let r = await fetchJson(`${base}/api/v1/user/getUser`, H, 12000);
  summarizeRows("user/getUser", r);

  // ۲) crm/people — رجیستری افراد (مالک/متقاضی!)
  r = await fetchJson(`${base}/api/v1/crm/people?page=1&limit=10`, H, 15000);
  summarizeRows("crm/people", r);
  r = await fetchJson(`${base}/api/v1/crm/people/suggest?q=آ&limit=10`, H, 12000);
  summarizeRows("crm/people/suggest", r);

  // ۳) sellerBoard — فروشنده‌ها (مالک‌ها؟)
  r = await fetchJson(`${base}/api/v1/crm/sellerBoard?page=1&limit=5`, H, 15000);
  summarizeRows("crm/sellerBoard", r);

  // ۴) buyerBoard — خریدارها (متقاضی‌ها؟)
  r = await fetchJson(`${base}/api/v1/crm/buyerBoard?page=1&limit=5`, H, 15000);
  summarizeRows("crm/buyerBoard", r);

  // ۵) getCustomerList — فهرست مشتریان
  r = await fetchJson(`${base}/api/v1/user/management/getCustomerList?page=1&limit=10`, H, 15000);
  summarizeRows("user/management/getCustomerList", r);

  // ۶) visit/getList — بازدیدها (متقاضی + آگهی)
  r = await fetchJson(`${base}/api/v1/visit/getList?page=1&limit=5`, H, 15000);
  summarizeRows("visit/getList", r);

  // ۷) lead/getList — سرنخ‌ها
  r = await fetchJson(`${base}/api/v1/lead/getList?page=1&limit=5`, H, 15000);
  summarizeRows("lead/getList", r);

  // ۸) estate/getSavedEstatesList
  r = await fetchJson(`${base}/api/v1/estate/getSavedEstatesList?page=1&limit=5`, H, 15000);
  summarizeRows("estate/getSavedEstatesList", r);

  // ۹) guide/me
  r = await fetchJson(`${base}/api/v1/guide/me`, H, 12000);
  summarizeRows("guide/me", r);

  // ۱۰) frontDesk/myEntries
  r = await fetchJson(`${base}/api/v1/frontDesk/myEntries?page=1&limit=5`, H, 15000);
  summarizeRows("frontDesk/myEntries", r);

  // ۱۱) report/deals
  r = await fetchJson(`${base}/api/v1/report/deals?page=1&limit=5`, H, 15000);
  summarizeRows("report/deals", r);
}

const { writeFileSync, mkdirSync } = await import("node:fs");
mkdirSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226", { recursive: true });
writeFileSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226/probe-phase4.log", OUT.join("\n"), "utf8");
log(`\nشاهد: probe-phase4.log`);
