import { Database } from 'bun:sqlite';
const db = new Database('/home/z/my-project/db/custom.db', { readonly: true });
console.log('=== JobLock rows ===');
for (const r of db.query('SELECT * FROM JobLock').all() as any[]) console.log(JSON.stringify(r).slice(0, 300));
console.log('\n=== dept-disc jobs latest ===');
for (const r of db.query("SELECT jobId, status, substr(detailJson, 1, 260) as dj, updatedAt FROM SyncJobState WHERE jobId LIKE 'dept-disc-%' ORDER BY updatedAt DESC LIMIT 6").all() as any[]) console.log(`${r.jobId} [${r.status}] @${new Date(r.updatedAt).toISOString()} — ${(r.dj ?? '').slice(0, 200)}`);
db.close();
