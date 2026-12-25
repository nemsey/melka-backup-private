/**
 * golden-discovery-probe.ts — DIR-GOLDEN-DISCOVERIES-2026-12-26 · گام صفر
 * ------------------------------------------------------------------------
 * پروب زندهٔ فراژرف برای کشف مسیرهای تازهٔ استخراج مالک M1 و متقاضی M2:
 *   · KSH/RLM (jahat v2): ساختار کامل ردیف estate/getList احرازشده + کاندیدهای
 *     جزئیات آگهی (estate/get با پارامترهای مختلف) + حل userId مالک
 *   · MKT (melketun CRM): ساختار contacts/filings · contacts/potentials · نمای جزئیات
 *   · ASH (ashyaneh): کاندیدهای API عمومی
 *
 * قانون ۱۶ (صداقت): هر یافته با شاهد زنده؛ هر شکست صادقانه ثبت می‌شود.
 * اجرا: bun scripts/golden-discovery-probe.ts
 */
// bun خودش .env/.env.local را می‌خواند — بررسی زنده:
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL غایب — bun env autoload نشده");

const { readMotherSession } = await import("../src/lib/integrations/jahat/session-vault");

const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

/* ───────────────── کمکی: چک‌کوتاه یک پاسخ ───────────────── */
function shapeOf(payload: unknown): string {
  try {
    const j = payload as Record<string, unknown>;
    const d = Array.isArray(j) ? j : (j.data ?? j);
    if (Array.isArray(d)) {
      let s = `rows=${d.length}`;
      if (d.length > 0) {
        const first = d[0] as Record<string, unknown>;
        s += ` fields=${Object.keys(first).filter((k) => !/file|image|avatar|bucket/i.test(k)).slice(0, 40).join(",")}`;
      }
      if (j.meta) s += ` meta=${JSON.stringify(j.meta)}`;
      return s;
    }
    return JSON.stringify(payload).slice(0, 300);
  } catch { return String(payload).slice(0, 200); }
}

async function fetchJson(url: string, headers: Record<string, string>, timeoutMs = 15000): Promise<{ status: number; body: unknown; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: controller.signal, cache: "no-store" });
    const text = await res.text();
    let body: unknown = null;
    try { body = JSON.parse(text); } catch { /* HTML */ }
    return { status: res.status, body, text };
  } finally { clearTimeout(timer); }
}

/* ═══════════════════ ۱) KSH/RLM — ساختار کامل ردیف estate/getList ═══════════════════ */
log("════════ ۱) KSH/RLM — جستجوی طلایی در ردیف کامل estate ═════════");
for (const deptKey of ["kalanshahr", "royalmelk"] as const) {
  const sess = await readMotherSession(null, deptKey);
  const bearer = sess?.token ?? sess?.localStorage?.accessToken ?? null;
  if (!bearer) { log(`${deptKey}: سشنی در خزانه نیست`); continue; }
  const base = deptKey === "kalanshahr" ? "https://api.kalanshahr.com" : "https://api.royalmelk.com";
  log(`\n─── ${deptKey} (توکن ${bearer.slice(0, 18)}… via=${sess.via}) ───`);
  const H = { Authorization: `Bearer ${bearer}` };

  // ۱-۱) ردیف کامل estate/getList — همهٔ فیلدها + جستجوی اطلاعات مالک
  const r1 = await fetchJson(`${base}/api/v1/estate/getList?page=1&limit=3`, H);
  log(`estate/getList: HTTP ${r1.status}`);
  if (r1.status === 200 && r1.body) {
    const j = r1.body as Record<string, unknown>;
    const rows = (Array.isArray(j) ? j : (j.data ?? [])) as Array<Record<string, unknown>>;
    if (rows.length > 0) {
      const allKeys = new Set<string>();
      for (const row of rows) Object.keys(row).forEach((k) => allKeys.add(k));
      log(`  تمام کلیدهای ردیف: ${[...allKeys].join(", ")}`);
      // جستجوی عمیق هر چیزی شبیه مالک/کاربر
      const first = rows[0];
      const str = JSON.stringify(first);
      log(`  ردیف اول (کوتاه): ${str.slice(0, 1200)}`);
      // آیا ownerships هست؟
      const own = (first as Record<string, unknown>).ownerships ?? (first as Record<string, unknown>).owners;
      if (own) log(`  ownerships: ${JSON.stringify(own).slice(0, 300)}`);
      // آیا آبجکت user هست؟
      const user = (first as Record<string, unknown>).user ?? (first as Record<string, unknown>).owner;
      if (user) log(`  user/owner آبجکت: ${JSON.stringify(user).slice(0, 400)}`);
    }
  } else {
    log(`  پاسخ: ${r1.text.slice(0, 150)}`);
  }

  // ۱-۲) کاندیدهای جزئیات آگهی — شاید مالک با نام/موبایل در جزئیات باشد
  const estateUuid = (() => {
    const j = r1.body as Record<string, unknown> | null;
    const rows = (j ? (Array.isArray(j) ? j : (j.data ?? [])) : []) as Array<Record<string, unknown>>;
    return rows[0]?.uuid ? String(rows[0].uuid) : null;
  })();
  const estateCode = (() => {
    const j = r1.body as Record<string, unknown> | null;
    const rows = (j ? (Array.isArray(j) ? j : (j.data ?? [])) : []) as Array<Record<string, unknown>>;
    return rows[0]?.code ? String(rows[0].code) : (rows[0]?.estateCode ? String(rows[0].estateCode) : null);
  })();
  log(`  نمونه uuid=${estateUuid} code=${estateCode}`);

  const detailCandidates: Array<[string, string]> = [];
  if (estateUuid) {
    detailCandidates.push(
      [`estate/get?uuid=${estateUuid}`, `${base}/api/v1/estate/get?uuid=${estateUuid}`],
      [`estate/get/${estateUuid}`, `${base}/api/v1/estate/get/${estateUuid}`],
      [`estate/${estateUuid}`, `${base}/api/v1/estate/${estateUuid}`],
      [`public/estate/${estateUuid}`, `${base}/api/v1/public/estate/${estateUuid}`],
    );
  }
  if (estateCode) {
    detailCandidates.push(
      [`estate/get?estateCode=${estateCode}`, `${base}/api/v1/estate/get?estateCode=${estateCode}`],
      [`estate/get?code=${estateCode}`, `${base}/api/v1/estate/get?code=${estateCode}`],
    );
  }
  for (const [label, url] of detailCandidates) {
    const r = await fetchJson(url, H, 10000);
    log(`  کاندید ${label}: HTTP ${r.status} — ${r.status === 200 ? shapeOf(r.body).slice(0, 250) : r.text.slice(0, 80)}`);
  }

  // ۱-۳) حل userId مالک — کاندیدهای حل کاربر
  const userId = (() => {
    const j = r1.body as Record<string, unknown> | null;
    const rows = (j ? (Array.isArray(j) ? j : (j.data ?? [])) : []) as Array<Record<string, unknown>>;
    const own = (rows[0]?.ownerships ?? rows[0]?.owners) as Array<Record<string, unknown>> | undefined;
    return own?.[0]?.userId ? String(own[0].userId) : null;
  })();
  if (userId) {
    log(`  جستجوی حل userId=${userId.slice(0, 12)}…`);
    const userCandidates: Array<[string, string]> = [
      [`user/get?userId=${userId}`, `${base}/api/v1/user/get?userId=${userId}`],
      [`user/getById?userId=${userId}`, `${base}/api/v1/user/getById?userId=${userId}`],
      [`user/get/${userId}`, `${base}/api/v1/user/get/${userId}`],
      [`user/management/getUserById?userId=${userId}`, `${base}/api/v1/user/management/getUserById?userId=${userId}`],
      [`account/user/${userId}`, `${base}/api/v1/account/user/${userId}`],
      [`public/user/${userId}`, `${base}/api/v1/public/user/${userId}`],
    ];
    for (const [label, url] of userCandidates) {
      const r = await fetchJson(url, H, 8000);
      log(`    ${label}: HTTP ${r.status} — ${r.status === 200 ? shapeOf(r.body).slice(0, 200) : r.text.slice(0, 60)}`);
    }
  }

  // ۱-۴) فهرست جستجوی عمومی — شامل اطلاعات تماس؟
  const rpub = await fetchJson(`${base}/api/v1/public/estate/search?page=1&limit=2`, {});
  log(`  public/estate/search: HTTP ${rpub.status} — ${rpub.status === 200 ? shapeOf(rpub.body).slice(0, 250) : ""}`);
  if (rpub.status === 200 && rpub.body) {
    const j = rpub.body as Record<string, unknown>;
    const rows = (Array.isArray(j) ? j : (j.data ?? [])) as Array<Record<string, unknown>>;
    if (rows.length > 0) {
      log(`  ردیف عمومی اول: ${JSON.stringify(rows[0]).slice(0, 700)}`);
    }
  }
}

/* ═══════════════════ ۲) MKT — نمای خصوصی و contacts ═══════════════════ */
log(`\n════════ ۲) MKT — کشف مسیرهای خصوصی CRM ═════════`);
// سشن CRM از خزانه (کوکی‌ها)
const mktSess = await readMotherSession(null, "melketun");
if (mktSess?.token) {
  log(`سشن MKT موجود (${mktSess.via})`);
} else {
  log("سشن MKT به شکل مادر نیست — از بار credential بررسی می‌شود (پروب جداگانه)");
}

/* ═══════════════════ ۳) ASH — کاندیدهای عمومی ═══════════════════ */
log(`\n════════ ۳) ASH — کاندیدهای عمومی ═════════`);
for (const [label, url] of [
  ["home", "https://ashyaneh.co/"],
  ["api/properties", "https://ashyaneh.co/api/properties"],
  ["api/visits", "https://ashyaneh.co/api/visitrequests"],
] as Array<[string, string]>) {
  const r = await fetchJson(url, {}, 10000);
  log(`  ${label}: HTTP ${r.status} — ${r.text.slice(0, 100).replace(/\s+/g, " ")}`);
}

/* ذخیرهٔ شاهد */
const { writeFileSync, mkdirSync } = await import("node:fs");
mkdirSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226", { recursive: true });
writeFileSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226/probe-phase0.log", OUT.join("\n"), "utf8");
log(`\nشاهد ذخیره شد: download/DIR-GOLDEN-DISCOVERIES-20261226/probe-phase0.log`);
