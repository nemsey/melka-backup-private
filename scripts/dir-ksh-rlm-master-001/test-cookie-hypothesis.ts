#!/usr/bin/env bun
/** فرضیهٔ کوکی: آیا کوکی خزانه + Bearer = 403 و Bearer تنها = 200 روی pending؟ */
import { PrismaClient } from "@prisma/client";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
const db = new PrismaClient();
async function main() {
  const stored = await readMotherSession(db, "royalmelk");
  if (!stored) { console.log("سشن نیست"); return; }
  const token = stored.token ?? "";
  const cookie = stored.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  const url = "https://api.royalmelk.com/api/v1/clientEstateRequest/pending?page=1&limit=2";
  const tests: Array<[string, Record<string, string>]> = [
    ["Bearer تنها", { Authorization: `Bearer ${token}` }],
    ["Bearer + کوکی", { Authorization: `Bearer ${token}`, Cookie: cookie }],
    ["کوکی تنها", { Cookie: cookie }],
  ];
  for (const [label, headers] of tests) {
    const res = await fetch(url, { headers: { Accept: "application/json", ...headers } }).catch((e) => null);
    const body = res ? await res.json().catch(() => null) : null;
    const total = (body as { meta?: { total?: number } } | null)?.meta?.total;
    console.log(`${label}: ${res?.status ?? "ERR"} ${total !== undefined ? `· total=${total}` : ""}`);
  }
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
