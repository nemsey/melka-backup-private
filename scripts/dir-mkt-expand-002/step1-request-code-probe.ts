/**
 * DIR-MKT-EXPAND-002 · گام اول — پروب زندهٔ ردیف درخواست آذرملک:
 * هدف: یافتن فیلد «کد درخواست» واقعی منبع در ردیف‌های getClientRequestList
 * (بدون چاپ هیچ توکنی — فقط کلیدها و مقادیر نمونهٔ کد).
 * استفاده: bun scripts/dir-mkt-expand-002/step1-request-code-probe.ts
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";
import { getJahatDepartment } from "../../src/lib/integrations/jahat/departments";

async function main(): Promise<void> {
  const dept = getJahatDepartment("azarmelk");
  if (!dept) throw new Error("azarmelk dept not found");
  const stored = await readMotherSession(null as never, "azarmelk").catch(() => null);
  if (!stored) throw new Error("no mother session in vault");
  const token = stored.token ?? stored.localStorage?.accessToken ?? null;
  if (!token) throw new Error("no access token in vault session");
  const isJwt = token.split(".").length === 3;
  console.log("[session] via=vault token-kind=", isJwt ? "JWT" : "raw");
  console.log("[session] horizon=", new Date(stored.expiresAt).toISOString());

  const res = await fetch(`${dept.apiBase}/api/v1/admin/estate/getClientRequestList?page=1&limit=5`, {
    headers: { Accept: "application/json", ...(isJwt ? { Authorization: `Bearer ${token}` } : { authorization: token }) },
    cache: "no-store",
  });
  console.log("[http]", res.status);
  const body = (await res.json()) as Record<string, unknown>;
  const rows = Array.isArray(body.data) ? (body.data as Record<string, unknown>[]) : [];
  console.log("[rows]", rows.length);
  if (rows.length === 0) {
    console.log("[body-keys]", Object.keys(body));
    return;
  }
  const dump = (obj: unknown, prefix = ""): void => {
    if (Array.isArray(obj)) {
      console.log(`${prefix}[] len=${obj.length}`);
      if (obj.length > 0 && typeof obj[0] === "object" && obj[0] !== null) dump(obj[0], `${prefix}[0].`);
      return;
    }
    if (obj && typeof obj === "object") {
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        if (v === null || v === undefined) { console.log(`${prefix}${k} = null`); continue; }
        if (typeof v === "object") { console.log(`${prefix}${k} : {object}`); dump(v, `${prefix}${k}.`); continue; }
        const s = String(v);
        console.log(`${prefix}${k} = ${s.length > 70 ? `${s.slice(0, 70)}…` : s}`);
      }
      return;
    }
  };
  console.log("=== FULL ROW[0] ===");
  dump(rows[0]);
  console.log("=== code-ish fields across rows ===");
  const codeish = new Set<string>();
  for (const r of rows) {
    for (const k of Object.keys(r)) {
      if (/code|Code|id|Id|ID|number|Number|request|Request|title|Title/.test(k)) codeish.add(k);
    }
  }
  for (const k of [...codeish].sort()) {
    console.log(`  ${k} →`, JSON.stringify(rows.slice(0, 5).map((r) => (r[k] === undefined ? null : String(r[k]).slice(0, 40)))));
  }
}

main().catch((err) => {
  console.error("FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
