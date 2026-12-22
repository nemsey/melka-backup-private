import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  console.log("=== SyncState (last 5) ===");
  const ss = await db.$queryRawUnsafe("SELECT * FROM SyncState ORDER BY rowid DESC LIMIT 5") as any[];
  for (const s of ss) console.log(JSON.stringify(s).slice(0, 300));
  console.log("\n=== SyncDLQ / DeadLetter (last 5) ===");
  try {
    const dlq = await db.$queryRawUnsafe("SELECT * FROM SyncDLQ ORDER BY rowid DESC LIMIT 5") as any[];
    for (const d of dlq) console.log(JSON.stringify(d).slice(0, 250));
    if (dlq.length === 0) console.log("(empty)");
  } catch (e) { console.log("SyncDLQ:", String(e).slice(0, 100)); }
  console.log("\n=== CircuitBreakerState ===");
  try {
    const cb = await db.$queryRawUnsafe("SELECT * FROM CircuitBreakerState LIMIT 10") as any[];
    for (const c of cb) console.log(JSON.stringify(c).slice(0, 250));
    if (cb.length === 0) console.log("(empty)");
  } catch (e) { console.log("CircuitBreakerState:", String(e).slice(0, 100)); }
}
main().finally(() => db.$disconnect());
