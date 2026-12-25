/**
 * golden-discovery-probe3.ts — فاز ۳: مسیرهای حساب سایت عمومی + جزئیات عمومی آگهی
 *猜想: توکن پنل (JWT) به‌عنوان X-Site-Token روی سایت عمومی + public/estate/{uuid}
 */
const { readMotherSession } = await import("../src/lib/integrations/jahat/session-vault");

const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

async function fetchJson(url: string, headers: Record<string, string>, timeoutMs = 15000, method = "GET", body?: unknown) {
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
  const site = deptKey === "kalanshahr" ? "https://kalanshahr.com" : "https://royalmelk.com";
  const api = deptKey === "kalanshahr" ? "https://api.kalanshahr.com" : "https://api.royalmelk.com";
  const sess = await readMotherSession(null, deptKey);
  const bearer = sess?.token ?? sess?.localStorage?.accessToken;
  if (!bearer) { log(`${deptKey}: توکن غایب`); continue; }
  log(`\n═══════════ ${deptKey} ═══════════`);

  // ۱) جزئیات عمومی آگهی — با نمونهٔ uuid از استخر
  const rl = await fetchJson(`${api}/api/v1/estate/getList?page=1&limit=1`, { Authorization: `Bearer ${bearer}` });
  const j = rl.body as Record<string, unknown> | null;
  const rows = (j ? (Array.isArray(j) ? j : (j.data ?? [])) : []) as Array<Record<string, unknown>>;
  const uuid = rows[0]?.id ? String(rows[0].id) : null;
  const ownerId = ((rows[0]?.ownerships as Array<Record<string, unknown>> | undefined)?.[0]?.userId) as string | undefined;
  const adviserId = ((rows[0]?.adviserIds as string[] | undefined)?.[0]) as string | undefined;
  log(`نمونه: estate uuid=${uuid} ownerId=${ownerId} adviserId=${adviserId}`);

  if (uuid) {
    for (const [label, url] of [
      ["public/estate/{uuid}", `${api}/api/v1/public/estate/${uuid}`],
    ] as Array<[string, string]>) {
      const r = await fetchJson(url, {}, 12000);
      log(`  ${label}: HTTP ${r.status}`);
      if (r.status === 200) {
        const jj = r.body as Record<string, unknown>;
        const d = (Array.isArray(jj) ? jj : (jj.data ?? jj)) as Record<string, unknown>;
        log(`    کلیدها: ${Object.keys(d).join(", ")}`);
        // جستجوی تماس/مالک/کارشناس
        const s = JSON.stringify(d);
        const phoneM = s.match(/09\d{9}/);
        log(`    موبایل در پاسخ: ${phoneM ? phoneM[0] : "ندارد"}`);
        for (const k of Object.keys(d)) {
          if (/user|owner|advisor|contact|phone|mobile/i.test(k)) log(`    ${k} = ${JSON.stringify(d[k]).slice(0, 250)}`);
        }
      } else {
        log(`    ${r.text.slice(0, 100)}`);
      }
    }
  }

  // ۲) account/* روی سایت عمومی با X-Site-Token = توکن پنل
  const accH = { "X-Site-Token": bearer, Authorization: `Bearer ${bearer}` };
  const accCandidates: Array<[string, string]> = [
    ["site account/me", `${site}/api/v1/account/me`],
    ["site account/user", `${site}/api/v1/account/user`],
    ["site account/profile", `${site}/api/v1/account/profile`],
    ["site account/estate/list", `${site}/api/v1/account/estate/list`],
    ["site account/estate/registry", `${site}/api/v1/account/estate/registry`],
    ["site account/requests", `${site}/api/v1/account/requests`],
    ["site account/request/list", `${site}/api/v1/account/request/list`],
    ["site account/estate/getList", `${site}/api/v1/account/estate/getList`],
  ];
  for (const [label, url] of accCandidates) {
    const r = await fetchJson(url, accH, 8000);
    if (r.status !== 404) log(`  ${label}: HTTP ${r.status} — ${r.status === 200 ? String(r.text).slice(0, 180) : r.text.slice(0, 80)}`);
  }

  // ۳) همان کاندیدها روی زیردامنهٔ API
  const apiAccCandidates: Array<[string, string]> = [
    ["api account/me", `${api}/api/v1/account/me`],
    ["api account/user", `${api}/api/v1/account/user`],
    ["api account/estate/list", `${api}/api/v1/account/estate/list`],
    ["api account/requests", `${api}/api/v1/account/requests`],
    ["api account/request/list", `${api}/api/v1/account/request/list`],
  ];
  for (const [label, url] of apiAccCandidates) {
    const r = await fetchJson(url, accH, 8000);
    if (r.status !== 404) log(`  ${label}: HTTP ${r.status} — ${r.status === 200 ? String(r.text).slice(0, 180) : r.text.slice(0, 80)}`);
  }

  // ۴) پروفایل مشاور عمومی — adviserId حل می‌شود؟
  if (adviserId) {
    for (const [label, url] of [
      ["public/advisor (all)", `${api}/api/v1/public/advisor`],
      ["advisor/{id}", `${api}/api/v1/public/advisor/${adviserId}`],
      ["user/getById", `${api}/api/v1/user/getById?userId=${adviserId}`],
    ] as Array<[string, string]>) {
      const r = await fetchJson(url, { Authorization: `Bearer ${bearer}` }, 8000);
      log(`  ${label}: HTTP ${r.status} — ${r.status === 200 ? String(r.text).slice(0, 200) : ""}`);
    }
  }
}

const { writeFileSync, mkdirSync } = await import("node:fs");
mkdirSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226", { recursive: true });
writeFileSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226/probe-phase3.log", OUT.join("\n"), "utf8");
log(`\nشاهد: probe-phase3.log`);
