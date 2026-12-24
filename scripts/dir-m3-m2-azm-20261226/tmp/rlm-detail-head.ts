import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
const dept = getJahatDepartment("royalmelk")!;
const sess = await readMotherSession(db, "royalmelk");
const token = sess?.token ?? null;
const res = await fetch(`${dept.apiBase}/api/v1/public/estate/ab7b65ec-7038-4bbd-9c5c-03b68dab86a2`, { headers: { Accept: "application/json" }, cache: "no-store" });
const j = await res.json() as { data?: Record<string, unknown> };
const d = j.data ?? {};
console.log("keys:", Object.keys(d).join(","));
for (const k of ["adviser", "advisers", "advisor", "user", "owner", "ownerships", "contact", "agency", "creator", "agent", "files"]) {
  if (k in d) console.log(`\n${k}:`, JSON.stringify(d[k])?.slice(0, 600));
}
await db.$disconnect();
