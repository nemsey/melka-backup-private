#!/usr/bin/env bun
/** DIR-KSH-RLM-MASTER-001 — ساختار کامل ردیف M1/M2 منبع AZM (زنجیرهٔ آدرس کامل) */
import { PrismaClient } from "@prisma/client";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";
const db = new PrismaClient();
async function main() {
  const chain = await refreshVaultSessionTokens(db, "azarmelk").catch(() => null);
  if (!chain?.accessToken) { console.log("❌ توکن نیست"); return; }
  const h = { Accept: "application/json", Authorization: `Bearer ${chain.accessToken}` };
  // M1 — رجیستری مالک آگهی‌محور
  const r1 = await fetch("https://api.azarmelk.com/api/v1/admin/owner/getEstateListById?page=1&limit=2", { headers: h }).then((x) => x.json());
  const rows1 = (r1.data ?? r1) as Record<string, unknown>[];
  console.log("═══ M1 getEstateListById — ردیف کامل نخست ═══");
  console.log(JSON.stringify(rows1[0], null, 1).slice(0, 2500));
  // M2 — درخواست‌های مشتری
  const r2 = await fetch("https://api.azarmelm.com/api/v1/admin/estate/getClientRequestList?page=1&limit=1", { headers: h }).catch(() => null);
  const r2b = await fetch("https://api.azarmelk.com/api/v1/admin/estate/getClientRequestList?page=1&limit=1", { headers: h }).then((x) => x.json());
  const rows2 = (r2b.data ?? r2b) as Record<string, unknown>[];
  console.log("\n═══ M2 getClientRequestList — ردیف کامل نخست ═══");
  console.log(JSON.stringify(rows2[0], null, 1).slice(0, 2500));
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
