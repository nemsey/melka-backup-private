/**
 * golden-discovery-probe6.ts — فاز ۶:
 *   · estate/get روی املاکِ مالکِ خودِ حساب (شاید نقش USER برای املاک خودش دسترسی دارد)
 *   · public/account/requests · public/account/me با X-Site-Token
 *   · clientEstateRequest/get?estateId=… (کاربر عادی شاید جزئیات درخواست خودش را ببیند)
 *   · clientEstateRequest/customerSummary
 */
const { readMotherSession } = await import("../src/lib/integrations/jahat/session-vault");

const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

async function fetchJson(url: string, headers: Record<string, string>, timeoutMs = 20000, method = "GET", body?: unknown) {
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
  const XH = { "X-Site-Token": bearer, Authorization: `Bearer ${bearer}` };

  // شناسهٔ کاربر خودِ حساب
  const me = await fetchJson(`${base}/api/v1/user/getUser`, H, 10000);
  const meData = (me.body as Record<string, unknown> | null)?.data as Record<string, unknown> | undefined;
  const myUserId = meData?.id ? String(meData.id) : null;
  log(`user id حساب: ${myUserId}`);

  // ۱) یافتن املاک مالک خودِ حساب از استخر (تمام صفحات — تا ۳ صفحه)
  let myEstate: { uuid: string; code: unknown } | null = null;
  let otherEstate: { uuid: string; code: unknown } | null = null;
  for (let page = 1; page <= 3 && (!myEstate || !otherEstate); page++) {
    const r = await fetchJson(`${base}/api/v1/estate/getList?page=${page}&limit=50`, H, 20000);
    const j = r.body as Record<string, unknown> | null;
    const rows = (j ? (Array.isArray(j) ? j : (j.data ?? [])) : []) as Array<Record<string, unknown>>;
    for (const row of rows) {
      const owns = (row.ownerships as Array<Record<string, unknown>> | undefined) ?? [];
      const isMine = owns.some((o) => String(o.userId) === myUserId);
      if (isMine && !myEstate) myEstate = { uuid: String(row.id), code: row.estateCode };
      if (!isMine && !otherEstate) otherEstate = { uuid: String(row.id), code: row.estateCode };
    }
  }
  log(`املاک خودِ حساب: ${myEstate ? `uuid=${myEstate.uuid} code=${myEstate.code}` : "هیچ"}`);
  log(`نمونهٔ ملک دیگر: ${otherEstate ? `uuid=${otherEstate.uuid} code=${otherEstate.code}` : "هیچ"}`);

  // ۲) estate/get — روی ملک خودی و غیرخودی
  for (const [label, est] of [["ملک خودی", myEstate], ["ملک دیگر", otherEstate]] as Array<[string, { uuid: string; code: unknown } | null]>) {
    if (!est) continue;
    const r = await fetchJson(`${base}/api/v1/estate/get?estateId=${est.uuid}`, H, 15000);
    log(`  estate/get (${label} ${est.code}): HTTP ${r.status}`);
    if (r.status === 200) {
      const j = r.body as Record<string, unknown>;
      const d = (j.data ?? j) as Record<string, unknown>;
      log(`    کلیدها: ${Object.keys(d).slice(0, 50).join(", ")}`);
      const s = JSON.stringify(d);
      const phones = s.match(/09\d{9}/g);
      log(`    موبایل‌ها: ${phones ? [...new Set(phones)].join(", ") : "ندارد"}`);
      const own = d.ownerships ?? d.owners ?? d.user ?? d.owner;
      if (own) log(`    ownerships/user: ${JSON.stringify(own).slice(0, 400)}`);
    } else {
      log(`    ${r.text.slice(0, 110)}`);
    }
  }

  // ۳) public/account/* با X-Site-Token روی دامنهٔ API
  for (const [label, url] of [
    ["public/account/me", `${base}/api/v1/public/account/me`],
    ["public/account/requests", `${base}/api/v1/public/account/requests`],
    ["public/account/saved", `${base}/api/v1/public/account/saved`],
  ] as Array<[string, string]>) {
    const r = await fetchJson(url, XH, 12000);
    log(`  ${label} (X-Site-Token): HTTP ${r.status} — ${r.status === 200 ? r.text.slice(0, 250) : r.text.slice(0, 90)}`);
  }

  // ۴) clientEstateRequest/get — جزئیات درخواست خودی
  const rget = await fetchJson(`${base}/api/v1/clientEstateRequest/getList?page=1&limit=50`, H, 15000);
  const jget = rget.body as Record<string, unknown> | null;
  const reqRows = (jget ? (Array.isArray(jget) ? jget : (jget.data ?? [])) : []) as Array<Record<string, unknown>>;
  log(`  clientEstateRequest/getList: HTTP ${rget.status} rows=${reqRows.length}`);
  if (reqRows.length > 0) {
    const reqId = reqRows[0].id ?? reqRows[0].estateRequestId ?? null;
    log(`    ردیف اول: ${JSON.stringify(reqRows[0]).slice(0, 500)}`);
    if (reqId) {
      const rg = await fetchJson(`${base}/api/v1/clientEstateRequest/get?id=${reqId}`, H, 12000);
      log(`    clientEstateRequest/get?id: HTTP ${rg.status} — ${rg.status === 200 ? rg.text.slice(0, 400) : rg.text.slice(0, 90)}`);
    }
  }

  // ۵) customerSummary
  const rcs = await fetchJson(`${base}/api/v1/clientEstateRequest/customerSummary`, H, 12000);
  log(`  customerSummary: HTTP ${rcs.status} — ${rcs.text.slice(0, 250)}`);
}

const { writeFileSync, mkdirSync } = await import("node:fs");
mkdirSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226", { recursive: true });
writeFileSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226/probe-phase6.log", OUT.join("\n"), "utf8");
log(`\nشاهد: probe-phase6.log`);
