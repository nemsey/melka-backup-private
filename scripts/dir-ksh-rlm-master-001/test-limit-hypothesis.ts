#!/usr/bin/env bun
/** فرضیهٔ limit: آیا limit=50 روی pending 403 می‌دهد؟ */
import { PrismaClient } from "@prisma/client";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";
const db = new PrismaClient();
async function main() {
  const chain = await refreshVaultSessionTokens(db, "royalmelk").catch(() => null);
  if (!chain?.accessToken) { console.log("توکن نیست"); return; }
  for (const [label, url] of [
    ["limit=2", "https://api.royalmelk.com/api/v1/clientEstateRequest/pending?page=1&limit=2"],
    ["limit=50", "https://api.royalmelk.com/api/v1/clientEstateRequest/pending?page=1&limit=50"],
    ["بدون پارامتر", "https://api.royalmelk.com/api/v1/clientEstateRequest/pending"],
  ] as const) {
    const res = await fetch(url, { headers: { Accept: "application/json", Authorization: `Bearer ${chain.accessToken}` } }).catch(() => null);
    const body = res ? await res.json().catch(() => null) : null;
    const total = (body as { meta?: { total?: number } } | null)?.meta?.total;
    console.log(`${label}: ${res?.status ?? "ERR"} ${total !== undefined ? `· total=${total}` : ""}`);
  }
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
