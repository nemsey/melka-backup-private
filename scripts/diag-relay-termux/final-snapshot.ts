import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  const now = Date.now();
  console.log("=== Queue counts (now) ===");
  const groups = await db.relayQueue.groupBy({ by: ["status"], _count: true });
  for (const g of groups) console.log(g.status, "→", g._count);
  console.log("\n=== Throughput (done per window) ===");
  for (const w of [10, 60, 360]) {
    const since = new Date(now - w * 60000);
    const c = await db.relayQueue.count({ where: { status: "done", completedAt: { gt: since } } });
    console.log(`last ${w}min → ${c} done`);
  }
  console.log("\n=== Current device roundtrip ===");
  const d = await db.relayDevice.findFirst({ where: { revokedAt: null, lastSeenAt: { not: null } }, orderBy: { lastSeenAt: "desc" } });
  console.log(JSON.stringify({ deviceId: d?.deviceId, lastSeenAt: d?.lastSeenAt, lastHeartbeatAt: d?.lastHeartbeatAt, servedCount: d?.servedCount, errorCount: d?.errorCount, lastRoundtripMs: d?.lastRoundtripMs, lastIp: d?.lastIp }));
  console.log("\n=== Queue by URL host (pending) ===");
  const pending = await db.relayQueue.findMany({ where: { status: "pending" }, select: { url: true } });
  const hosts: Record<string, number> = {};
  for (const p of pending) { try { const h = new URL(p.url).host; hosts[h] = (hosts[h] ?? 0) + 1; } catch { hosts["?"] = (hosts["?"] ?? 0) + 1; } }
  for (const [h, c] of Object.entries(hosts).sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`${c}× ${h}`);
  console.log("\n=== Done by host (last 60min) ===");
  const doneRecent = await db.relayQueue.findMany({ where: { status: "done", completedAt: { gt: new Date(now - 3600000) } }, select: { url: true } });
  const dh: Record<string, number> = {};
  for (const p of doneRecent) { try { const h = new URL(p.url).host; dh[h] = (dh[h] ?? 0) + 1; } catch { dh["?"] = (dh["?"] ?? 0) + 1; } }
  for (const [h, c] of Object.entries(dh).sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`${c}× ${h}`);
}
main().finally(() => db.$disconnect());
