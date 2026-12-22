/**
 * DIR-MKT-EXPAND-002 · گام اول — آخرین جستجوی فراژرف برای کد عددی درخواست آذرملک:
 * getLogList · getCreatedList · getArchiveList · visit/getVisitList · advertise/getList
 * (هرکدام شاید درخواست‌ها را با کد عددی نمایش دهند)
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";
import { getJahatDepartment } from "../../src/lib/integrations/jahat/departments";

async function main(): Promise<void> {
  const dept = getJahatDepartment("azarmelk")!;
  const stored = await readMotherSession(null, "azarmelk").catch(() => null);
  if (!stored) throw new Error("no vault session");
  const token = stored.token ?? stored.localStorage?.accessToken ?? null;
  if (!token) throw new Error("no token");
  const isJwt = token.split(".").length === 3;
  const H = { Accept: "application/json", ...(isJwt ? { Authorization: `Bearer ${token}` } : { authorization: token }) };

  const paths = [
    "/api/v1/admin/estate/getLogList?page=1&limit=5",
    "/api/v1/admin/estate/getCreatedList?page=1&limit=5",
    "/api/v1/admin/estate/getArchiveList?page=1&limit=5",
    "/api/v1/admin/visit/getVisitList?page=1&limit=5",
    "/api/v1/admin/advertise/getList?page=1&limit=5",
    "/api/v1/admin/estate/getAdviserList?page=1&limit=5",
    "/api/v1/admin/estate/PartnershipEstate/getList?page=1&limit=5",
    "/api/v1/admin/estate/UpdateEstate/getList?page=1&limit=5",
  ];
  for (const p of paths) {
    const r = await fetch(`${dept.apiBase}${p}`, { headers: H, cache: "no-store" }).catch(() => null);
    if (!r) { console.log(p.split("?")[0].split("/").pop(), "→ network"); continue; }
    if (r.status !== 200) { console.log(p.split("?")[0].split("/").pop(), "→ HTTP", r.status); continue; }
    const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    let rows: Array<Record<string, unknown>> = [];
    if (Array.isArray(body.data)) rows = body.data as Array<Record<string, unknown>>;
    else if (body.data && typeof body.data === "object") {
      const d = body.data as Record<string, unknown>;
      for (const v of Object.values(d)) if (Array.isArray(v)) { rows = v as Array<Record<string, unknown>>; break; }
      if (rows.length === 0) rows = [d];
    }
    const codeKeys = rows.length > 0 ? Object.keys(rows[0]).filter((k) => /code|Code|^id$/.test(k)) : [];
    console.log(`${p.split("?")[0].split("/").pop()} → 200 rows=${rows.length} codeKeys=${codeKeys.join(",") || "-"} keys=${rows.length ? Object.keys(rows[0]).slice(0, 10).join(",") : ""}`);
    if (codeKeys.length > 0) console.log("   samples:", JSON.stringify(rows.slice(0, 2).map((x) => Object.fromEntries(codeKeys.map((c) => [c, x[c]])))).slice(0, 220));
  }
}

main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
