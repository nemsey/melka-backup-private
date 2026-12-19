import { Database } from 'bun:sqlite';
const db = new Database('/home/z/my-project/db/custom.db', { readonly: true });
console.log('=== recent SyncJobState rows ===');
const rows = db.query("SELECT jobId, jobKind, status, substr(COALESCE(detailJson, ''), 1, 600) as dp, updatedAt FROM SyncJobState ORDER BY updatedAt DESC LIMIT 25").all() as any[];
for (const r of rows) { console.log(`--- ${r.jobId} [${r.jobKind}/${r.status}] @${r.updatedAt}`); console.log('   ', (r.dp ?? '').replace(/\s+/g, ' ').slice(0, 500)); }
console.log('\n=== M1 owner coverage per tenantId ===');
for (const r of db.query("SELECT tenantId, COUNT(*) as total, SUM(CASE WHEN rawOwnerName IS NOT NULL AND rawOwnerName != '' THEN 1 ELSE 0 END) as withOwner, SUM(CASE WHEN rawOwnerMobile IS NOT NULL AND rawOwnerMobile != '' THEN 1 ELSE 0 END) as withOwnerMobile FROM PropertyRecord GROUP BY tenantId").all() as any[]) console.log(JSON.stringify(r));
console.log('\n=== M2 customer coverage per tenantId ===');
for (const r of db.query("SELECT tenantId, COUNT(*) as total, SUM(CASE WHEN customerName IS NOT NULL AND customerName != '' THEN 1 ELSE 0 END) as withCustomer, SUM(CASE WHEN customerMobile IS NOT NULL AND customerMobile != '' THEN 1 ELSE 0 END) as withCustomerMobile FROM RequestRecord GROUP BY tenantId").all() as any[]) console.log(JSON.stringify(r));
db.close();
