#!/usr/bin/env bun
/**
 * DIR-KSH-RLM-AZM-MIRROR-001 · فاز ۱ (P0) — دستیابی به «نقش مشاور» (کلید AZM-mirror)
 * ----------------------------------------------------------------------------
 * مسیرهای A→E طبق فرمان:
 *   A — بازورود از پنل مادر جهات (app.jahatcrm.ir): دسترس‌پذیری + agencies + تست توکن AZM
 *   B — کشف جریان ارتقای نقش در v2 (upgrade/verify/become-advisor/join/...)
 *   C — تست Cross-tenant با توکن AZM روی KSH/RLM
 *   D — اندپوینت‌های USER-scope معادل (user/account/client/me/*)
 *   E — (جدا) کاوش پنل تحت Playwright — فایل phase1-panel-intercept.ts
 *
 * Stealth (قانون ۱۳): بین اندپوینت‌ها ۳ث · بین دپارتمان‌ها ۱.۵ث
 * AuditLog (قانون ۲۰): هر فراخوانی = endpoint:status:rows:duration_ms
 */
import { Database } from "bun:sqlite";
import { createDecipheriv, createCipheriv, createHash } from "node:crypto";
import { writeFileSync, mkdirSync } from "fs";
import { randomUUID } from "crypto";

const REPO = "/home/z/my-project";
const OUT_DIR = `${REPO}/download/DIR-KSH-RLM-AZM-MIRROR-001`;
mkdirSync(OUT_DIR, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── خزانه ───
const dbRW = new Database(`${REPO}/db/custom.db`);
type SessionRow = { id: string; department: string; via: string; obtainedAt: number; expiresAt: number; payloadEnc: string };
function decryptPayload(payloadEnc: string, keys: string[]): any | null {
  for (const keyEnv of keys) {
    try {
      const key = createHash("sha256").update(`arm-token-enc:${keyEnv}`).digest();
      const buf = Buffer.from(payloadEnc, "base64");
      const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
      d.setAuthTag(buf.subarray(12, 28));
      return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
    } catch { /* next key */ }
  }
  return null;
}
function encryptPayload(obj: unknown, keyEnv: string): string {
  const key = createHash("sha256").update(`arm-token-enc:${keyEnv}`).digest();
  const iv = randomBytes12();
  const c = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([c.update(Buffer.from(JSON.stringify(obj), "utf8")), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64");
}
function randomBytes12(): Buffer {
  return Buffer.from(Array.from({ length: 12 }, () => Math.floor(Math.random() * 256)));
}
const VAULT_KEYS = [process.env.MELK_TOKEN_KEY, process.env.MELK_TOKEN_KEY_LOCAL].filter(Boolean) as string[];

function readSession(dept: string): { material: any; row: SessionRow } | null {
  const row = dbRW.query("SELECT * FROM DepartmentSession WHERE department = ?").get(dept) as SessionRow | null;
  if (!row) return null;
  const material = decryptPayload(row.payloadEnc, VAULT_KEYS);
  if (!material) return null;
  return { material, row };
}
function writeSessionToken(dept: string, accessToken: string, refreshToken: string | null) {
  const s = readSession(dept);
  if (!s) return;
  const material = { ...s.material, token: accessToken };
  if (refreshToken) material.localStorage = { ...(material.localStorage ?? {}), refreshToken, accessToken, token: accessToken };
  dbRW.query("UPDATE DepartmentSession SET payloadEnc = ?, obtainedAt = ?, updatedAt = ? WHERE department = ?")
    .run(encryptPayload(material, VAULT_KEYS[0]), Date.now(), Date.now(), dept);
}

function jwtExpMs(jwt: string): number | null {
  try { return (JSON.parse(Buffer.from(jwt.split(".")[1], "base64").toString()).exp as number) * 1000; } catch { return null; }
}

// ─── تمدید توکن (زنجیرهٔ خودتمدیدشونده) ───
const DEPTS: Record<string, { apiBase: string; refresh: string }> = {
  kalanshahr: { apiBase: "https://api.kalanshahr.com", refresh: "/api/v1/user/requestNewAccessTokenWithRefreshToken" },
  royalmelk: { apiBase: "https://api.royalmelk.com", refresh: "/api/v1/user/requestNewAccessTokenWithRefreshToken" },
  azarmelk: { apiBase: "https://api.azarmelk.com", refresh: "/api/v1/client/iam/auth/requestNewAccessTokenWithRefreshToken" },
};

async function ensureFreshToken(dept: string): Promise<string | null> {
  const s = readSession(dept);
  if (!s) return null;
  const tok = s.material?.token as string | undefined;
  const rt = (s.material?.localStorage?.refreshToken ?? s.material?.localStorage?.token_refresh ?? null) as string | null;
  if (tok && jwtExpMs(tok) && jwtExpMs(tok)! > Date.now() + 120_000) return tok;
  if (!rt) return tok ?? null;
  const cfg = DEPTS[dept];
  const res = await fetch(`${cfg.apiBase}${cfg.refresh}`, {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ refresh_token: rt }),
  }).catch(() => null);
  if (!res || !res.ok) return tok ?? null;
  const env = (await res.json().catch(() => null)) as any;
  const at = env?.data?.accessToken ?? env?.accessToken ?? null;
  const nrt = env?.data?.refreshToken ?? env?.refreshToken ?? null;
  if (!at) return tok ?? null;
  writeSessionToken(dept, String(at), nrt ? String(nrt) : null);
  console.log(`  [token] ${dept}: چرخش موفق زنجیرهٔ تمدید (افق تازه)`);
  return String(at);
}

// ─── AuditLog ───
function audit(action: string, detail: unknown) {
  dbRW.query("INSERT INTO AuditLog (id, action, actor, detail, createdAt, operation, entityType, recordCount, accessScope, tenantId) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(randomUUID(), action, "glm", JSON.stringify(detail), Date.now(), "phase1-advisor-role", "endpoint", 1, "OWNER", "melk-tabriz");
}

// ─── پروب عمومی ───
type ProbeResult = { path: string; status: number | string; rows: number | null; keys: string | null; ms: number };
async function probe(base: string, path: string, token: string | null, opts: { method?: string; body?: unknown; headerStyle?: "bearer" | "raw" } = {}): Promise<ProbeResult> {
  const t0 = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (token) {
      if (opts.headerStyle === "raw") headers.authorization = token;
      else headers.Authorization = `Bearer ${token}`;
    }
    if (opts.body) headers["Content-Type"] = "application/json";
    const res = await fetch(`${base}${path}`, {
      method: opts.method ?? "GET", signal: controller.signal, cache: "no-store", headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let rows: number | null = null, keys: string | null = null;
    const ct = res.headers.get("content-type") ?? "";
    if (res.status === 200 && ct.includes("json")) {
      const body = (await res.json().catch(() => null)) as any;
      const data = body?.data ?? body;
      if (Array.isArray(data)) { rows = data.length; keys = data.length ? Object.keys(data[0]).slice(0, 10).join(",") : "(empty)"; }
      else if (data && typeof data === "object") { rows = -1; keys = Object.keys(data).slice(0, 10).join(","); }
    } else if (res.status !== 200) {
      const t = (await res.text().catch(() => "")).slice(0, 80);
      keys = t.replace(/\s+/g, " ");
    }
    return { path, status: res.status, rows, keys, ms: Date.now() - t0 };
  } catch (e) {
    return { path, status: `ERR:${(e as Error).name}`, rows: null, keys: null, ms: Date.now() - t0 };
  } finally { clearTimeout(timer); }
}

// ═══ اجرای مسیرهای A→D ═══
const results: Record<string, any> = { directive: "DIR-KSH-RLM-AZM-MIRROR-001", phase: "1 — نقش مشاور", at: new Date().toISOString() };

async function main() {
  // تمدید سه توکن
  const tokens: Record<string, string | null> = {};
  for (const dept of ["kalanshahr", "royalmelk", "azarmelk"]) {
    tokens[dept] = await ensureFreshToken(dept);
    console.log(`  [token] ${dept}: ${tokens[dept] ? (jwtExpMs(tokens[dept]!)! > Date.now() ? "زنده" : "منقضی") : "غایب"}`);
    await sleep(1500);
  }

  // ─── مسیر A — پلتفرم مادر app.jahatcrm.ir ───
  console.log("\n═══ مسیر A — پلتفرم مادر (app.jahatcrm.ir) ═══");
  const PLATFORM = "https://app.jahatcrm.ir";
  const pathA: ProbeResult[] = [];
  const probesA: Array<[string, string | null]> = [
    ["/api/v1/platform/auth/agencies", null],
    ["/api/v1/platform/auth/agencies", tokens.azarmelk],
    ["/api/v1/admin/owner/getEstateListById?page=1&limit=2", tokens.azarmelk],
    ["/api/v1/client/estate/getList?page=1&limit=2", tokens.azarmelk],
    ["/api/v1/user/getUser", tokens.azarmelk],
  ];
  for (const [p, tok] of probesA) {
    const r = await probe(PLATFORM, p, tok);
    pathA.push(r);
    console.log(`  ${r.status} ${p}${r.rows !== null ? ` rows=${r.rows}` : ""} ${r.keys ?? ""}`.slice(0, 140));
    audit("MIRROR_001_P1_A", { platform: PLATFORM, path: p, status: r.status, rows: r.rows, ms: r.ms, token: tok ? (tok === tokens.azarmelk ? "azm" : "-") : "anon" });
    await sleep(3000);
  }
  results.pathA = pathA;

  // ─── مسیر B — جریان ارتقای نقش در v2 ───
  console.log("\n═══ مسیر B — اندپوینت‌های ارتقای نقش v2 ═══");
  const upgradePaths = [
    ["POST", "/api/v1/user/upgrade", {}],
    ["POST", "/api/v1/user/verify", {}],
    ["POST", "/api/v1/user/become-advisor", {}],
    ["POST", "/api/v1/auth/join", {}],
    ["POST", "/api/v1/agency/join", {}],
    ["GET", "/api/v1/user/permissions", null],
    ["GET", "/api/v1/user/current", null],
    ["GET", "/api/v1/accessRole/getList", null],
    ["GET", "/api/v1/user/roles", null],
  ] as Array<[string, string, unknown]>;
  const pathB: Record<string, ProbeResult[]> = {};
  for (const dept of ["kalanshahr", "royalmelk"]) {
    pathB[dept] = [];
    console.log(`  — ${dept} —`);
    for (const [m, p, body] of upgradePaths) {
      const r = await probe(DEPTS[dept].apiBase, p, tokens[dept], { method: m as any, body: body ?? undefined });
      pathB[dept].push(r);
      console.log(`  ${r.status} [${m}] ${p} ${r.keys ?? ""}`.slice(0, 140));
      audit("MIRROR_001_P1_B", { dept, path: p, method: m, status: r.status, rows: r.rows, ms: r.ms });
      await sleep(3000);
    }
  }
  results.pathB = pathB;

  // ─── مسیر C — Cross-tenant با توکن AZM ───
  console.log("\n═══ مسیر C — تست Cross-tenant (توکن AZM روی KSH/RLM) ═══");
  const golden = [
    "/api/v1/admin/owner/getEstateListById?page=1&limit=2",
    "/api/v1/admin/estate/getClientRequestList?page=1&limit=2",
    "/api/v1/estate/getList?page=1&limit=2",
  ];
  const pathC: Record<string, ProbeResult[]> = {};
  for (const dept of ["kalanshahr", "royalmelk"]) {
    pathC[dept] = [];
    for (const p of golden) {
      const r = await probe(DEPTS[dept].apiBase, p, tokens.azarmelk);
      pathC[dept].push(r);
      console.log(`  ${r.status} ${dept} ${p}`.slice(0, 120));
      audit("MIRROR_001_P1_C", { dept, path: p, status: r.status, rows: r.rows, ms: r.ms });
      await sleep(3000);
    }
  }
  results.pathC = pathC;

  // ─── مسیر D — اندپوینت‌های USER-scope معادل ───
  console.log("\n═══ مسیر D — جاروی USER-scope (فقط مسیرهای آزمایش‌نشده/کلیدی) ═══");
  const userScopePaths = [
    "/api/v1/user/getUser",
    "/api/v1/user/getList?page=1&limit=2",
    "/api/v1/user/getById?id=1",
    "/api/v1/account/getList?page=1&limit=2",
    "/api/v1/account/me",
    "/api/v1/client/dashboard/owner/getList?page=1&limit=2",
    "/api/v1/client/estate/getList?page=1&limit=2",
    "/api/v1/me",
    "/api/v1/profile",
    "/api/v1/user/profile",
    "/api/v1/estate/getList?page=1&limit=2",
    "/api/v1/estate/get?id=1",
    "/api/v1/estate/owners?page=1&limit=2",
    "/api/v1/ownership/getList?page=1&limit=2",
    "/api/v1/request/getList?page=1&limit=2",
    "/api/v1/estateRequest/getList?page=1&limit=2",
    "/api/v1/clientEstateRequest/pending?page=1&limit=100",
    "/api/v1/clientEstateRequest/pending?page=2&limit=100",
    "/api/v1/clientEstateRequest/all?page=1&limit=100",
    "/api/v1/clientEstateRequest/getList?page=1&limit=100",
    "/api/v1/notification/getList?page=1&limit=5",
    "/api/v1/search/getList?page=1&limit=5",
    "/api/v1/crm/customer/getCustomerAndOwnerList?page=1&limit=2",
    "/api/v1/crm/taskTitleSuggestions",
  ];
  const pathD: Record<string, ProbeResult[]> = {};
  for (const dept of ["kalanshahr", "royalmelk"]) {
    pathD[dept] = [];
    console.log(`  — ${dept} —`);
    for (const p of userScopePaths) {
      const r = await probe(DEPTS[dept].apiBase, p, tokens[dept]);
      pathD[dept].push(r);
      const mark = r.status === 200 && r.rows ? " ★" : "";
      console.log(`  ${r.status} ${p}${r.rows ? ` rows=${r.rows === -1 ? "obj" : r.rows}` : ""}${mark} ${r.keys ?? ""}`.slice(0, 150));
      audit("MIRROR_001_P1_D", { dept, path: p, status: r.status, rows: r.rows, ms: r.ms });
      await sleep(3000);
    }
  }
  results.pathD = pathD;

  writeFileSync(`${OUT_DIR}/phase1-advisor-role.json`, JSON.stringify(results, null, 2));
  console.log(`\nشاهد: ${OUT_DIR}/phase1-advisor-role.json`);
  dbRW.close();
}

main().catch((e) => { console.error("FAILED:", e); dbRW.close(); process.exit(1); });
