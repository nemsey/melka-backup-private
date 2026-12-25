/**
 * golden-discovery-probe2.ts — DIR-GOLDEN-DISCOVERIES-2026-12-26 · فاز ۲
 * ------------------------------------------------------------------------
 * چرخش توکن (refresh) + پروب عمیق مسیرهای طلایی:
 *   · چرخش accessToken از refreshToken خزانه (الگوی session-renewal رسمی)
 *   · ردیف کامل estate/getList احرازشده (تمام فیلدها — دنبال نام/موبایل مالک)
 *   · کاندیدهای جزئیات + حل userId مالک + مسیرهای درخواست
 * اجرا: bun scripts/golden-discovery-probe2.ts
 */
const { readMotherSession, storeMotherSession, newMotherSessionMaterial } = await import("../src/lib/integrations/jahat/session-vault");

const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

interface ProbeResult { status: number; body: unknown; text: string }
async function fetchJson(url: string, headers: Record<string, string>, timeoutMs = 15000, method = "GET", body?: unknown): Promise<ProbeResult> {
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
    try { parsed = JSON.parse(text); } catch { /* HTML */ }
    return { status: res.status, body: parsed, text };
  } finally { clearTimeout(timer); }
}

/** چرخش توکن از refreshToken خزانه — الگوی رسمی DIR-TOKEN-EXTRACT-001 */
async function rotate(deptKey: "kalanshahr" | "royalmelk"): Promise<string | null> {
  const sess = await readMotherSession(null, deptKey);
  if (!sess) { log(`${deptKey}: سشن غایب`); return null; }
  const refresh = sess.localStorage?.refreshToken ?? null;
  if (!refresh) { log(`${deptKey}: refreshToken غایب`); return null; }
  const base = deptKey === "kalanshahr" ? "https://api.kalanshahr.com" : "https://api.royalmelk.com";
  const r = await fetchJson(`${base}/api/v1/user/requestNewAccessTokenWithRefreshToken`, {}, 15000, "POST", { refresh_token: refresh });
  const j = r.body as { accessToken?: string; refreshToken?: string; message?: string } | null;
  if (r.status !== 200 && r.status !== 201 || !j?.accessToken) {
    log(`${deptKey}: چرخش ناموفق HTTP ${r.status} — ${r.text.slice(0, 120)}`);
    return null;
  }
  // ذخیرهٔ سشن تازه در خزانه (چرخش refreshToken — معماری رسمی)
  await storeMotherSession(null, deptKey, newMotherSessionMaterial({
    cookies: [
      { name: "accessToken", value: j.accessToken, domain: new URL(base).hostname, path: "/", expires: -1, httpOnly: false, secure: true, sameSite: "Lax" },
      { name: "refreshToken", value: j.refreshToken ?? refresh, domain: new URL(base).hostname, path: "/", expires: -1, httpOnly: false, secure: true, sameSite: "Lax" },
    ],
    localStorage: { ...(sess.localStorage ?? {}), accessToken: j.accessToken, refreshToken: j.refreshToken ?? refresh, token: j.accessToken },
    token: j.accessToken,
    via: "rest-login",
    persistentKeys: sess.persistentKeys,
  }, { ttlMs: 100 * 24 * 3600 * 1000 }));
  log(`${deptKey}: چرخش موفق (${j.message ?? ""}) — توکن تازه ${j.accessToken.length}کاراکتری در خزانه`);
  return j.accessToken;
}

/* ═════════ ۱) چرخش + پروب عمیق KSH/RLM ═════════ */
for (const deptKey of ["kalanshahr", "royalmelk"] as const) {
  const base = deptKey === "kalanshahr" ? "https://api.kalanshahr.com" : "https://api.royalmelk.com";
  log(`\n═══════════ ${deptKey} ═══════════`);
  const bearer = (await rotate(deptKey)) ?? (await readMotherSession(null, deptKey))?.token;
  if (!bearer) continue;
  const H = { Authorization: `Bearer ${bearer}` };

  // ۱-۱) ردیف کامل estate/getList احرازشده
  const r1 = await fetchJson(`${base}/api/v1/estate/getList?page=1&limit=5`, H);
  log(`estate/getList: HTTP ${r1.status}`);
  if (r1.status === 200 && r1.body) {
    const j = r1.body as Record<string, unknown>;
    const rows = (Array.isArray(j) ? j : (j.data ?? [])) as Array<Record<string, unknown>>;
    log(`  rows=${rows.length} meta=${JSON.stringify(j.meta ?? {})}`);
    if (rows.length > 0) {
      const allKeys = new Set<string>();
      for (const row of rows) Object.keys(row).forEach((k) => allKeys.add(k));
      log(`  کلیدها: ${[...allKeys].join(", ")}`);
      log(`  ردیف اول کامل:\n${JSON.stringify(rows[0], null, 1).slice(0, 2500)}`);
      // درج عمیق: همهٔ جاده‌های user/owner
      const deep = (obj: unknown, path: string, depth: number) => {
        if (depth > 4 || !obj || typeof obj !== "object") return;
        for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
          const p = `${path}.${k}`;
          if (/user|owner|phone|mobile|name|advisor/i.test(k) && v) log(`    ${p} = ${JSON.stringify(v).slice(0, 150)}`);
          if (typeof v === "object") deep(v, p, depth + 1);
        }
      };
      log("  ── جستجوی عمیق user/owner/phone در ردیف اول:");
      deep(rows[0], "row", 0);
    }
  } else {
    log(`  ${r1.text.slice(0, 150)}`);
  }

  // ۱-۲) pending M2 (شاهد زندهٔ رویال‌ملک — برای KSH چه می‌شود؟)
  for (const [label, url] of [
    ["clientEstateRequest/pending", `${base}/api/v1/clientEstateRequest/pending`],
    ["clientEstateRequest/getList", `${base}/api/v1/clientEstateRequest/getList`],
    ["clientEstateRequest/pending?limit=100", `${base}/api/v1/clientEstateRequest/pending?limit=100`],
  ] as Array<[string, string]>) {
    const r = await fetchJson(url, H, 15000);
    const j = r.body as Record<string, unknown> | null;
    const rows = j ? (Array.isArray(j) ? j : (j.data ?? [])) as unknown[] : [];
    log(`  ${label}: HTTP ${r.status} rows=${rows.length}`);
    if (rows.length > 0 && deptKey === "kalanshahr") {
      log(`    ردیف اول: ${JSON.stringify(rows[0]).slice(0, 600)}`);
    }
  }

  // ۱-۳) کاندیدهای مالک‌محور (رجیستری مالک لهجهٔ v2)
  for (const [label, url] of [
    ["user/owner/getList", `${base}/api/v1/user/owner/getList`],
    ["account/estate/list", `${base}/api/v1/account/estate/list`],
    ["account/estate/registry", `${base}/api/v1/account/estate/registry`],
  ] as Array<[string, string]>) {
    const r = await fetchJson(url, H, 10000);
    const j = r.body as Record<string, unknown> | null;
    const rows = j ? (Array.isArray(j) ? j : (j.data ?? [])) as unknown[] : [];
    log(`  ${label}: HTTP ${r.status} rows=${rows.length}${r.status !== 200 ? " — " + r.text.slice(0, 60) : ""}`);
  }
}

/* ذخیرهٔ شاهد */
const { writeFileSync, mkdirSync } = await import("node:fs");
mkdirSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226", { recursive: true });
writeFileSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226/probe-phase2.log", OUT.join("\n"), "utf8");
log(`\nشاهد: download/DIR-GOLDEN-DISCOVERIES-20261226/probe-phase2.log`);
