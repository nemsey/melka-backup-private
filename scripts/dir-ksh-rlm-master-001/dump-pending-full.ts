#!/usr/bin/env bun
/** DIR-KSH-RLM-MASTER-001 — ادامهٔ ردیف pending: بلوک user (متقاضی) + otherActiveAdvisors */
import { PrismaClient } from "@prisma/client";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";
const db = new PrismaClient();
async function main() {
  const chain = await refreshVaultSessionTokens(db, "royalmelk").catch(() => null);
  if (!chain?.accessToken) { console.log("❌ توکن نیست"); return; }
  const res = await fetch("https://api.royalmelk.com/api/v1/clientEstateRequest/pending?page=1&limit=3", {
    headers: { Accept: "application/json", Authorization: `Bearer ${chain.accessToken}` },
  });
  const body = (await res.json()) as { data?: Record<string, unknown>[] };
  const rows = body.data ?? [];
  for (const row of rows.slice(0, 2)) {
    const r = row as { estateRequest?: Record<string, unknown>; user?: Record<string, unknown>; otherActiveAdvisors?: unknown };
    console.log("═══ user (متقاضی) ═══");
    console.log(JSON.stringify(r.estateRequest?.user ?? r.user ?? "ندارد", null, 1).slice(0, 800));
    console.log("═══ otherActiveAdvisors ═══");
    console.log(JSON.stringify(r.otherActiveAdvisors ?? "ندارد", null, 1).slice(0, 300));
    console.log("── price:", r.estateRequest?.minTotalPrice, "تا", r.estateRequest?.maxTotalPrice, "· title:", r.estateRequest?.title);
    console.log();
  }
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
