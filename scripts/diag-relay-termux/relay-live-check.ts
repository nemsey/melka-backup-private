import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  const now = Date.now();
  const fa = (ms: number) => ms < 60000 ? `${Math.round(ms/1000)}s` : ms < 3600000 ? `${Math.round(ms/60000)}min` : `${Math.round(ms/3600000)}h`;
  console.log("=== RELAY DEVICES ===");
  const devices = await db.relayDevice.findMany({ orderBy: { lastSeenAt: "desc" } });
  for (const d of devices) {
    console.log(JSON.stringify({
      deviceId: d.deviceId, name: d.name ?? null, revokedAt: d.revokedAt,
      lastSeenAt: d.lastSeenAt, lastSeenAgo: d.lastSeenAt ? fa(now - d.lastSeenAt.getTime()) : null,
      lastHeartbeatAt: d.lastHeartbeatAt, heartbeatAgo: d.lastHeartbeatAt ? fa(now - d.lastHeartbeatAt.getTime()) : null,
      createdAt: d.createdAt
    }, null, 1));
  }
  console.log("\n=== RELAY QUEUE (status counts) ===");
  const groups = await db.relayQueue.groupBy({ by: ["status"], _count: true });
  for (const g of groups) console.log(g.status, "→", g._count);
  console.log("\n=== LAST 10 QUEUE EVENTS ===");
  const q = await db.relayQueue.findMany({ orderBy: [{ completedAt: "desc" }, { dispatchedAt: "desc" }, { enqueuedAt: "desc" }], take: 10 });
  for (const item of q) console.log(JSON.stringify({ id: item.id, kind: item.kind ?? item.payloadType, status: item.status, enq: item.enqueuedAt, disp: item.dispatchedAt, done: item.completedAt, doneAgo: item.completedAt ? fa(now - item.completedAt.getTime()) : null }));
  console.log("\n=== LAST 15 RELAY AUDIT LOGS ===");
  const audits = await db.auditLog.findMany({ where: { OR: [{ action: { contains: "RELAY" } }, { action: { contains: "relay" } }] }, orderBy: { createdAt: "desc" }, take: 15 });
  for (const a of audits) console.log(a.createdAt?.toISOString(), a.action, (a.detail ?? "").slice(0, 140));
}
main().finally(() => db.$disconnect());
