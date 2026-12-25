/**
 * golden-discovery-probe5.ts — فاز ۵: آزمون مسیرهای شاهکار AZM روی KSH/RLM
 * admin/owner/getEstateListById (مالک با نام+موبایل) + client/dashboard/owner/getList
 */
const { readMotherSession } = await import("../src/lib/integrations/jahat/session-vault");

const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

async function fetchJson(url: string, headers: Record<string, string>, timeoutMs = 25000, method = "GET", body?: unknown) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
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

  // ۱) مسیرهای شاهکار AZM — هرگز روی KSH/RLM آزموده نشده بودند
  const golden: Array<[string, string]> = [
    ["admin/owner/getEstateListById (AZM masterpiece)", `${base}/api/v1/admin/owner/getEstateListById`],
    ["admin/owner/getEstateListById?page=1&limit=5", `${base}/api/v1/admin/owner/getEstateListById?page=1&limit=5`],
    ["client/dashboard/owner/getList", `${base}/api/v1/client/dashboard/owner/getList`],
    ["crm/customer/getCustomerAndOwnerList", `${base}/api/v1/crm/customer/getCustomerAndOwnerList`],
    ["admin/estate/getClientRequestList (AZM M2)", `${base}/api/v1/admin/estate/getClientRequestList`],
    ["client/dashboard/estate/getRequestList", `${base}/api/v1/client/dashboard/estate/getRequestList`],
    ["client/estate/getList (v1)", `${base}/api/v1/client/estate/getList`],
    ["client/estate/get (v1)", `${base}/api/v1/client/estate/get`],
  ];
  for (const [label, url] of golden) {
    const r = await fetchJson(url, H, 20000);
    const j = r.body as Record<string, unknown> | null;
    const rows = j ? (Array.isArray(j) ? j : (j.data ?? [])) as Array<Record<string, unknown>> : [];
    log(`  ${label}: HTTP ${r.status}${rows.length > 0 ? ` rows=${rows.length}` : ""}`);
    if (rows.length > 0) {
      log(`    کلیدها: ${Object.keys(rows[0]).join(", ")}`);
      log(`    ردیف اول: ${JSON.stringify(rows[0]).slice(0, 700)}`);
    } else if (r.status !== 200) {
      log(`    ${r.text.slice(0, 110)}`);
    } else {
      log(`    بدنه: ${r.text.slice(0, 220)}`);
    }
  }

  // ۲) user/getUser با پارامتر userId — شاید کاربر دیگر حل شود؟
  const me = await fetchJson(`${base}/api/v1/user/getUser`, H, 10000);
  const meData = (me.body as Record<string, unknown> | null)?.data as Record<string, unknown> | undefined;
  const sampleOwnerId = meData?.id ? String(meData.id) : null;
  if (sampleOwnerId) {
    for (const [label, url] of [
      ["user/getUser?userId=", `${base}/api/v1/user/getUser?userId=${sampleOwnerId}`],
      ["user/getUser?id=", `${base}/api/v1/user/getUser?id=${sampleOwnerId}`],
    ] as Array<[string, string]>) {
      const r = await fetchJson(url, H, 10000);
      log(`  ${label}${sampleOwnerId.slice(0, 8)}…: HTTP ${r.status} — ${r.status === 200 ? String(r.text).slice(0, 200) : r.text.slice(0, 80)}`);
    }
  }
}

const { writeFileSync, mkdirSync } = await import("node:fs");
mkdirSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226", { recursive: true });
writeFileSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226/probe-phase5.log", OUT.join("\n"), "utf8");
log(`\nشاهد: probe-phase5.log`);
