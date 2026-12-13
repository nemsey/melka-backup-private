import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const norm = (s: string) => s.replace(/\s+/g, " ").replace(/ي/g, "ی").replace(/ك/g, "ک").trim();
const profiles = await db.$queryRawUnsafe(`SELECT fullName, mobile FROM ExpertProfile WHERE tenantId != 'melk-tabriz' AND mobile IS NOT NULL AND mobile != ''`);
const exact = new Set<string>(); const normMap = new Map<string, string>();
for (const p of profiles as Array<{ fullName: string; mobile: string }>) { exact.add(p.fullName); if (!normMap.has(norm(p.fullName))) normMap.set(norm(p.fullName), p.mobile); }
const matched = await db.$queryRawUnsafe(`SELECT realtorNameNorm, COUNT(*) as n FROM PropertyRecord WHERE tenantId != 'melk-tabriz' AND realtorNameNorm IS NOT NULL GROUP BY realtorNameNorm`);
let total = 0, exactHit = 0, normHit = 0;
for (const m of matched as Array<{ realtorNameNorm: string; n: bigint }>) {
  const n = Number(m.n); total += n;
  if (exact.has(m.realtorNameNorm)) exactHit += n;
  else if (normMap.get(norm(m.realtorNameNorm))) normHit += n;
}
console.log(`total=${total} exact=${exactHit} +norm=${normHit} => ${exactHit + normHit}`);
await db.$disconnect();
