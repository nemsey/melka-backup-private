import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";
const dept = getJahatDepartment("royalmelk")!;
await refreshVaultSessionTokens(db, "royalmelk").catch(() => null);
const sess = await readMotherSession(db, "royalmelk");
const token = sess?.token ?? null;
const H = { Accept: "application/json", Authorization: `Bearer ${token}` };
for (const p of [
  "/api/v1/user/owner/getList?page=1&limit=3",
  "/api/v1/account/estate/list?page=1&limit=3",
  "/api/v1/account/estate/registry?page=1&limit=3",
  "/api/v1/account/owner/list?page=1&limit=3",
  "/api/v1/account/file/list?page=1&limit=3",
  "/api/v1/account/estates?page=1&limit=3",
  "/api/v1/client/estate/getList?page=1&limit=3",
  "/api/v1/clientEstate/getList?page=1&limit=3",
  "/api/v1/user/getUser",
]) {
  try {
    const res = await fetch(`${dept.apiBase}${p}`, { headers: H, cache: "no-store", signal: AbortSignal.timeout(20000) });
    const text = await res.text();
    console.log(`[${p.split("?")[0]}] → ${res.status}${res.ok ? " :: " + text.slice(0, 220) : ""}`);
  } catch (e) { console.log(`[${p}] ERR`); }
}
await db.$disconnect();
