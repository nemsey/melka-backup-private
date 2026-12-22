import { PrismaClient } from "@prisma/client";
import { computeRelayHealth } from "@/lib/relay/health";
const db = new PrismaClient();
async function main() {
  const now = Date.now();
  const fa = (ms: number) => ms < 60000 ? `${Math.round(ms/1000)}s` : ms < 3600000 ? `${Math.round(ms/60000)}min` : `${Math.round(ms/3600000)}h`;
  console.log("=== FULL HEALTH REPORT (computeRelayHealth) ===");
  const rep = await computeRelayHealth();
  console.log("verdict:", rep.verdict, "|", rep.verdictFa);
  for (const l of rep.layers) console.log(` [${l.state.toUpperCase()}] ${l.key} → ${l.detail}`);
  console.log("\n=== DEVICE edd15e / latest devices (full rows) ===");
  const devs = await db.relayDevice.findMany({ orderBy: { enrolledAt: "desc" }, take: 3 });
  for (const d of devs) console.log(JSON.stringify({ id: d.id, deviceId: d.deviceId, name: d.name, revokedAt: d.revokedAt, createdAt: d.createdAt, lastSeenAt: d.lastSeenAt, lastHeartbeatAt: d.lastHeartbeatAt }));
  console.log("\n=== PENDING QUEUE (top 8 by enqueuedAt) ===");
  const pend = await db.relayQueue.findMany({ where: { status: "pending" }, orderBy: { enqueuedAt: "desc" }, take: 8 });
  for (const p of pend) console.log(JSON.stringify({ id: p.id, kind: p.kind ?? null, enqueuedAt: p.enqueuedAt, age: fa(now - p.enqueuedAt.getTime()) }));
  console.log("\n=== LAST 6 COMPLETED ===");
  const done = await db.relayQueue.findMany({ where: { status: "done" }, orderBy: { completedAt: "desc" }, take: 6 });
  for (const d of done) console.log(JSON.stringify({ id: d.id, kind: d.kind ?? null, enq: d.enqueuedAt, done: d.completedAt, doneAgo: d.completedAt ? fa(now - d.completedAt.getTime()) : null }));
  console.log("\n=== DONE in last 30min / 6h / 24h ===");
  for (const w of [30, 360, 1440]) {
    const since = new Date(now - w * 60000);
    const c = await db.relayQueue.count({ where: { status: "done", completedAt: { gt: since } } });
    console.log(`${w}min window → ${c} done`);
  }
  console.log("\n=== Data freshness (Property/Request updatedAt) ===");
  const lp = await db.propertyRecord.findFirst({ orderBy: { updatedAt: "desc" }, select: { updatedAt: true } });
  const lr = await db.requestRecord.findFirst({ orderBy: { updatedAt: "desc" }, select: { updatedAt: true } });
  console.log("latest PropertyRecord.updatedAt:", lp?.updatedAt, lp ? fa(now - lp.updatedAt.getTime()) : "");
  console.log("latest RequestRecord.updatedAt:", lr?.updatedAt, lr ? fa(now - lr.updatedAt.getTime()) : "");
}
main().finally(() => db.$disconnect());
