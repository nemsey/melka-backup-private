import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const withMobile = await db.$queryRawUnsafe(`SELECT tenantId, COUNT(*) as n, SUM(CASE WHEN mobile IS NOT NULL AND mobile != '' THEN 1 ELSE 0 END) as withMobile FROM ExpertProfile GROUP BY tenantId`);
for (const r of withMobile as Array<{ tenantId: string; n: bigint; withMobile: bigint }>) console.log(`ExpertProfile ${r.tenantId}: total=${r.n} withMobile=${r.withMobile}`);
// ستون کارشناس در PropertyRecord = realtorNameNorm
const listings = await db.$queryRawUnsafe(`SELECT tenantId, realtorNameNorm, COUNT(*) as n FROM PropertyRecord WHERE tenantId != 'melk-tabriz' AND realtorNameNorm IS NOT NULL GROUP BY tenantId, realtorNameNorm ORDER BY n DESC LIMIT 15`);
for (const l of listings as Array<{ tenantId: string; realtorNameNorm: string; n: bigint }>) console.log(`listing expert [${l.tenantId}] ${l.realtorNameNorm} x${l.n}`);
// آیا نام کارشناسان فهرست M1 دپارتمان‌ها در رجیستری ExpertProfile موبایل دارند؟ (تطبیق نام)
const profiles = await db.$queryRawUnsafe(`SELECT tenantId, fullName, mobile FROM ExpertProfile WHERE tenantId != 'melk-tabriz'`);
const profileBy = new Map<string, string>();
for (const p of profiles as Array<{ tenantId: string; fullName: string; mobile: string }>) if (p.mobile && !profileBy.has(p.fullName)) profileBy.set(p.fullName, p.mobile);
const matched = await db.$queryRawUnsafe(`SELECT realtorNameNorm, COUNT(*) as n FROM PropertyRecord WHERE tenantId != 'melk-tabriz' AND realtorNameNorm IS NOT NULL GROUP BY realtorNameNorm`);
let total = 0, withTel = 0;
for (const m of matched as Array<{ realtorNameNorm: string; n: bigint }>) { total += Number(m.n); if (profileBy.has(m.realtorNameNorm)) withTel += Number(m.n); }
console.log(`M1 listings (3 jahat depts): rowsWithExpert=${total} rowsWithExpertMobile=${withTel}`);
await db.$disconnect();
