/**
 * DIR-MKT-EXPAND-002 · گام اول — پروب عمیق: کد درخواست در لهجه‌های دیگر آذرملک
 * اندپوینت‌های درخواستی که شاید فیلد کد عددی داشته باشند:
 *   · admin/estate/getClientRequest (جزئیات با id)
 *   · admin/estate/getRequestInfo (جزئیات)
 *   · client/dashboard/estate/getRequestList (لهجهٔ پنل کاربری)
 *   · admin/estate/getOwnRequestList
 * استفاده: bun scripts/dir-mkt-expand-002/step1-deep-code-probe.ts
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";
import { getJahatDepartment } from "../../src/lib/integrations/jahat/departments";

interface ProbeResult {
  path: string;
  status: number;
  rows: number;
  rowKeys: string[];
  codeish: Array<[string, unknown[]]>;
  sample: unknown;
}

async function main(): Promise<void> {
  const dept = getJahatDepartment("azarmelk")!;
  const stored = await readMotherSession(null as never, "azarmelk").catch(() => null);
  if (!stored) throw new Error("no vault session");
  const token = stored.token ?? stored.localStorage?.accessToken ?? null;
  if (!token) throw new Error("no token");
  const isJwt = token.split(".").length === 3;
  const H = { Accept: "application/json", ...(isJwt ? { Authorization: `Bearer ${token}` } : { authorization: token }) };

  // یک id واقعی از فهرست موجود
  const listRes = await fetch(`${dept.apiBase}/api/v1/admin/estate/getClientRequestList?page=1&limit=3`, { headers: H, cache: "no-store" });
  const listBody = (await listRes.json()) as { data?: Array<Record<string, unknown>> };
  const firstId = listBody.data?.[0]?.id;
  console.log("[seed id]", firstId);

  const targets: Array<[string, string]> = [
    ["admin/estate/getClientRequest", `?id=${firstId}&page=1&limit=10`],
    ["admin/estate/getRequestInfo", `?id=${firstId}&page=1&limit=10`],
    ["client/dashboard/estate/getRequestList", `?page=1&limit=10`],
    ["admin/estate/getOwnRequestList", `?page=1&limit=10`],
    ["crm/customer/getEstateRequestList", `?page=1&limit=10`],
    ["crm/customer/admin/getEstateRequestList", `?page=1&limit=10`],
  ];

  const results: ProbeResult[] = [];
  for (const [path, qs] of targets) {
    const url = `${dept.apiBase}/api/v1/${path}${qs}`;
    try {
      const res = await fetch(url, { headers: H, cache: "no-store" });
      if (res.status !== 200) {
        console.log(`[probe] ${path} → HTTP ${res.status}`);
        results.push({ path, status: res.status, rows: 0, rowKeys: [], codeish: [], sample: null });
        continue;
      }
      const body = (await res.json()) as Record<string, unknown>;
      // ممکن است خودش آبجکت جزئیات باشد نه پوشه
      let rows: Array<Record<string, unknown>> = [];
      if (Array.isArray(body.data)) rows = body.data as Array<Record<string, unknown>>;
      else if (body.data && typeof body.data === "object") rows = [body.data as Record<string, unknown>];
      else if (Array.isArray((body as unknown as { list?: unknown[] }).list)) rows = (body as unknown as { list: Array<Record<string, unknown>> }).list;
      const rowKeys = rows.length > 0 ? Object.keys(rows[0]) : Object.keys(body);
      const codeish: Array<[string, unknown[]]> = [];
      for (const k of rowKeys) {
        if (/code|Code|^id$|Id$|ID|number|Number/.test(k)) codeish.push([k, rows.slice(0, 3).map((r) => r[k])]);
      }
      const r: ProbeResult = { path, status: 200, rows: rows.length, rowKeys, codeish, sample: rows[0] ?? body };
      results.push(r);
      console.log(`[probe] ${path} → 200 rows=${rows.length} keys=${rowKeys.slice(0, 14).join(",")}`);
    } catch (err) {
      console.log(`[probe] ${path} → ERR ${err instanceof Error ? err.message : err}`);
    }
  }
  // ذخیرهٔ شکل پاسخ برای تحلیل بعدی (بدون توکن)
  const { writeFileSync } = await import("node:fs");
  writeFileSync(
    "/home/z/my-project/scripts/dir-mkt-expand-002/step1-deep-probe-out.json",
    JSON.stringify(results, (k, v) => (k === "sample" && v ? JSON.stringify(v).slice(0, 1200) : v), 2),
    "utf8",
  );
  console.log("saved → scripts/dir-mkt-expand-002/step1-deep-probe-out.json");
}

main().catch((err) => {
  console.error("FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
