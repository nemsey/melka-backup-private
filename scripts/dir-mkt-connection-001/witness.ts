/**
 * DIR-MKT-CONNECTION-001 — شاهد زندهٔ e2e
 * ---------------------------------------------------------------------------
 * ۱) ورود مالک (master-login از env — هرگز در لاگ/خروجی چاپ نمی‌شود)
 * ۲) /api/indicators → وجود کلید melketunApi (چراغ MKT) + وضعیت هر ۵ دپارتمان
 * ۳) /api/intelligence/status → وضعیت DIAG-DATA-003 پس از ترمیم ریشه‌ای
 *    (باید pass باشد — سن داده از حلقهٔ زنده) + Tier صادقانه + پیشنهادهای P11
 * خروجی: download/DIR-MKT-CONNECTION-001/live-witness.json
 */

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const OUT_DIR = "/home/z/my-project/download/DIR-MKT-CONNECTION-001";

function masterCode(): string {
  const env = readFileSync("/home/z/my-project/.env.local", "utf8");
  const m = env.match(/^MASTER_ACCESS_CODE=(.*)$/m);
  if (!m) throw new Error("MASTER_ACCESS_CODE در env نیست");
  return m[1].trim();
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const out: Record<string, unknown> = { at: new Date().toISOString(), base: BASE };

  // ۱) ورود مالک
  const login = await fetch(`${BASE}/api/v1/auth/master-login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ masterCode: masterCode() }),
  });
  const loginBody = (await login.json().catch(() => null)) as { token?: string } | null;
  if (!loginBody?.token) throw new Error(`login failed: HTTP ${login.status}`);
  const H = { authorization: `Bearer ${loginBody.token}` };
  out.login = { ok: true, http: login.status };

  // ۲) نشانگرهای اتصال — چراغ MKT + پنج دپارتمان
  const indRes = await fetch(`${BASE}/api/indicators`, { headers: H });
  const indBody = (await indRes.json().catch(() => null)) as
    | { ok: boolean; indicators: Array<{ key: string; label: string; connected: boolean; detail: string; checkedAt: string }> }
    | null;
  if (!indBody?.indicators) throw new Error(`indicators failed: HTTP ${indRes.status}`);
  const keys = indBody.indicators.map((i) => i.key);
  out.indicators = {
    ok: indBody.ok,
    count: indBody.indicators.length,
    keys,
    melketunApi: indBody.indicators.find((i) => i.key === "melketunApi") ?? null,
    departmentFive: ["melkPublicApi", "kalanshahrApi", "royalmelkApi", "azarmelkApi", "melketunApi"].map((k) => {
      const i = indBody.indicators.find((x) => x.key === k);
      return { key: k, connected: i?.connected ?? null, detail: i?.detail ?? "غایب" };
    }),
  };

  // ۳) وضعیت مغز — DIAG-DATA-003 پس از ترمیم + Tier صادقانه + پیشنهادهای شورا
  const brainRes = await fetch(`${BASE}/api/intelligence/status`, { headers: H });
  const brain = (await brainRes.json().catch(() => null)) as {
    ok: boolean;
    coreCycle?: {
      ranAt: string;
      tier: number;
      tierBasis: { linkedOutcomes: number; distinctPeriods: number };
      p10?: { checks?: Array<{ id: string; name: string; status: string; details: string }>; realProblems?: Array<{ checkId: string; details: string }> };
      p11?: { proposals?: Array<{ id: string; sourceCheckId: string; severity: string; rationale: string }>; executedCount: number };
    };
  } | null;
  if (!brain?.coreCycle) throw new Error(`intelligence status failed: HTTP ${brainRes.status}`);
  const core = brain.coreCycle;
  out.brain = {
    ok: brain.ok,
    ranAt: core.ranAt,
    tier: core.tier,
    tierBasis: core.tierBasis,
    diagData003: core.p10?.checks?.find((c) => c.id === "DIAG-DATA-003") ?? "غایب",
    dataFreshProblems: core.p10?.realProblems?.filter((p) => p.checkId === "DIAG-DATA-003") ?? [],
    p11Proposals: (core.p11?.proposals ?? []).map((p) => ({ id: p.id, sourceCheckId: p.sourceCheckId, severity: p.severity })),
    p11Data003Count: (core.p11?.proposals ?? []).filter((p) => p.sourceCheckId === "DIAG-DATA-003").length,
  };

  writeFileSync(`${OUT_DIR}/live-witness.json`, JSON.stringify(out, null, 2), "utf8");

  // خلاصهٔ کنسول (بدون هیچ رمز)
  const ind = out.indicators as { count: number; melketunApi: unknown };
  const brainOut = out.brain as { diagData003: unknown; tier: number; p11Data003Count: number };
  console.log("=== شاهد زندهٔ DIR-MKT-CONNECTION-001 ===");
  console.log("indicators:", ind.count, "کلید — MKT:", JSON.stringify(ind.melketunApi));
  console.log("DIAG-DATA-003:", JSON.stringify(brainOut.diagData003));
  console.log("tier:", brainOut.tier, "· p11 DATA-003 proposals:", brainOut.p11Data003Count);
}

main().catch((e) => {
  console.error("WITNESS_FAILED:", e instanceof Error ? e.message : String(e));
  process.exit(1);
});
