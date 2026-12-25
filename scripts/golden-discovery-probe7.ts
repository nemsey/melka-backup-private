/**
 * golden-discovery-probe7.ts — فاز ۷ (شکار طلایی):
 *   · clientEstateRequest/customerSummary?userId={uuid} — حل نام+موبایل کاربر مالک!
 *   · public/account/session — ساخت سشن سایت از توکن پنل → requests/saved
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

  // ۱) customerSummary با userId — از estates استخر
  const rl = await fetchJson(`${base}/api/v1/estate/getList?page=1&limit=10`, H, 20000);
  const j = rl.body as Record<string, unknown> | null;
  const rows = (j ? (Array.isArray(j) ? j : (j.data ?? [])) : []) as Array<Record<string, unknown>>;
  const ownerIds = new Set<string>();
  for (const row of rows) {
    for (const o of ((row.ownerships as Array<Record<string, unknown>>) ?? [])) {
      if (o.userId) ownerIds.add(String(o.userId));
    }
  }
  log(`ownerId های نمونه (${ownerIds.size}): ${[...ownerIds].slice(0, 3).map((x) => x.slice(0, 8) + "…").join(", ")}`);
  for (const oid of [...ownerIds].slice(0, 3)) {
    const r = await fetchJson(`${base}/api/v1/clientEstateRequest/customerSummary?userId=${oid}`, H, 12000);
    log(`  customerSummary userId=${oid.slice(0, 8)}…: HTTP ${r.status}`);
    log(`    پاسخ: ${r.text.slice(0, 400)}`);
  }

  // ۲) public/account/session — ساخت سشن سایت از توکن پنل
  const rs = await fetchJson(`${base}/api/v1/public/account/session`, { "Content-Type": "application/json", Authorization: `Bearer ${bearer}` }, 12000, "POST", { token: bearer });
  log(`  public/account/session: HTTP ${rs.status} — ${rs.text.slice(0, 250)}`);
  // شاید سشن با کوکی/بدنهٔ دیگر — فرم‌توکن هم ببینیم
  const rf = await fetchJson(`${base}/api/v1/public/account/form-token`, { "Content-Type": "application/json" }, 12000, "POST", {});
  log(`  public/account/form-token: HTTP ${rf.status} — ${rf.text.slice(0, 250)}`);

  // ۳) sms/sendOTP — مسیر OTP سایت عمومی (بدون پنل)
  // (صرفاً بررسی ساختار — ارسال واقعی انجام نمی‌شود)

  // ۴) websiteInbox/list — صندوق وب‌سایت (سرنخ‌های ثبت‌نامی عمومی!)
  const rwi = await fetchJson(`${base}/api/v1/websiteInbox/list?page=1&limit=10`, H, 12000);
  const jwi = rwi.body as Record<string, unknown> | null;
  const wiRows = (jwi ? (Array.isArray(jwi) ? jwi : (jwi.data ?? [])) : []) as Array<Record<string, unknown>>;
  log(`  websiteInbox/list: HTTP ${rwi.status} rows=${wiRows.length}`);
  if (rwi.status === 200) {
    if (wiRows.length > 0) log(`    ردیف اول: ${JSON.stringify(wiRows[0]).slice(0, 500)}`);
    else log(`    بدنه: ${rwi.text.slice(0, 200)}`);
  } else log(`    ${rwi.text.slice(0, 100)}`);

  // ۵) crm/getRelatedEstates — املاک مرتبط
  const rre = await fetchJson(`${base}/api/v1/crm/getRelatedEstates?page=1&limit=10`, H, 12000);
  log(`  crm/getRelatedEstates: HTTP ${rre.status} — ${rre.text.slice(0, 200)}`);
  const rrc = await fetchJson(`${base}/api/v1/crm/getRelatedCustomers?page=1&limit=10`, H, 12000);
  log(`  crm/getRelatedCustomers: HTTP ${rrc.status} — ${rrc.text.slice(0, 200)}`);
}

const { writeFileSync, mkdirSync } = await import("node:fs");
mkdirSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226", { recursive: true });
writeFileSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226/probe-phase7.log", OUT.join("\n"), "utf8");
log(`\nشاهد: probe-phase7.log`);
