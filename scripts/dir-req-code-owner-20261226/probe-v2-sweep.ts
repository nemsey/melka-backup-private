#!/usr/bin/env bun
/** جاروی نهایی اندپوینت‌های v2 (RLM/KSH) — هر مسیر محتملِ دادهٔ مالک/مشتری/فایل */
import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";

const PATHS = [
  "/api/v1/crm/customer/getList?page=1&limit=3",
  "/api/v1/crm/lead/getList?page=1&limit=3",
  "/api/v1/crm/contact/getList?page=1&limit=3",
  "/api/v1/user/getList?page=1&limit=3",
  "/api/v1/user/owner/getEstateList?page=1&limit=3",
  "/api/v1/user/owner/get?page=1&limit=3",
  "/api/v1/owner/getList?page=1&limit=3",
  "/api/v1/estate/owner/getList?page=1&limit=3",
  "/api/v1/client/owner/getList?page=1&limit=3",
  "/api/v1/account/owner/getList?page=1&limit=3",
  "/api/v1/account/file/list?page=1&limit=3",
  "/api/v1/estate/admin/getList?page=1&limit=3",
  "/api/v1/user/management/estate/getList?page=1&limit=3",
  "/api/v1/estate/get?estateId=00000000-0000-0000-0000-000000000000",
  "/api/v1/customer/getList?page=1&limit=3",
  "/api/v1/client/getList?page=1&limit=3",
  "/api/v1/clients?page=1&limit=3",
  "/api/v1/user/search?query=مالک",
  "/api/v1/crm/customer/search?query=a",
  "/api/v1/dashboard/summary",
  "/api/v1/guide/me",
  "/api/v1/notifications?page=1&limit=5",
  "/api/v1/label/getList?page=1&limit=3",
  "/api/v1/category/region-tree",
  "/api/v1/public/advisor",
];

for (const key of ["royalmelk", "kalanshahr"] as const) {
  const dept = getJahatDepartment(key)!;
  await refreshVaultSessionTokens(db, key).catch(() => null);
  const sess = await readMotherSession(db, key);
  const H: Record<string, string> = { Accept: "application/json", Authorization: `Bearer ${sess?.token ?? ""}` };
  console.log(`\n═══════ ${key} ═══════`);
  for (const p of PATHS) {
    const r = await fetch(`${dept.apiBase}${p}`, { headers: H, cache: "no-store", signal: AbortSignal.timeout(12000) }).catch(() => null);
    if (!r) { console.log(`  ${p.split("?")[0]} → ERR-timeout`); continue; }
    let info = "";
    if (r.ok) {
      try {
        const j = await r.json() as any;
        const data = j?.data;
        const rows = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
        if (rows.length > 0) info = `rows=${rows.length} keys=${Object.keys(rows[0]).slice(0, 14).join("|")}`;
        else if (data && typeof data === "object") info = `objkeys=${Object.keys(data).slice(0, 10).join("|")}`;
        else info = "empty";
      } catch { info = "(non-json)"; }
    }
    if (r.status !== 404) console.log(`  ${p.split("?")[0]} → ${r.status} ${info}`);
    await new Promise((s) => setTimeout(s, 350));
  }
}
await db.$disconnect();
