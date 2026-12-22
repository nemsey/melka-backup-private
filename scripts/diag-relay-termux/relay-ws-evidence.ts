import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  const now = Date.now();
  const fa = (ms: number) => ms < 60000 ? `${Math.round(ms/1000)}s` : ms < 3600000 ? `${Math.round(ms/60000)}min` : `${Math.round(ms/3600000)}h`;
  console.log("=== WS-related AuditLog (relay:websocket:*) — last 12 ===");
  const wsLogs = await db.auditLog.findMany({ where: { OR: [{ action: { contains: "websocket" } }, { action: { contains: "ws:" } }] }, orderBy: { createdAt: "desc" }, take: 12 });
  for (const a of wsLogs) console.log(a.createdAt?.toISOString(), "|", a.action, "|", (a.detail ?? "").slice(0, 160));
  if (wsLogs.length === 0) console.log("(none found)");
  console.log("\n=== CACHE hit/miss AuditLog (relay:cache:*) — last 8 ===");
  const cLogs = await db.auditLog.findMany({ where: { action: { contains: "cache" } }, orderBy: { createdAt: "desc" }, take: 8 });
  for (const a of cLogs) console.log(a.createdAt?.toISOString(), "|", a.action, "|", (a.detail ?? "").slice(0, 160));
  if (cLogs.length === 0) console.log("(none found)");
  console.log("\n=== RELAY_ENROLL/REGISTRATION logs today ===");
  const eLogs = await db.auditLog.findMany({ where: { AND: [{ action: { contains: "RELAY" } }, { createdAt: { gt: new Date(now - 6 * 3600000) } }] }, orderBy: { createdAt: "desc" }, take: 25 });
  for (const a of eLogs) console.log(a.createdAt?.toISOString(), "|", a.action, "|", (a.detail ?? "").slice(0, 130));
  console.log("\n=== All audit actions last 2h (frequency) ===");
  const recent = await db.auditLog.findMany({ where: { createdAt: { gt: new Date(now - 2 * 3600000) } }, select: { action: true } });
  const freq: Record<string, number> = {};
  for (const r of recent) freq[r.action] = (freq[r.action] ?? 0) + 1;
  const sorted = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 15);
  for (const [k, v] of sorted) console.log(`${v}× ${k}`);
}
main().finally(() => db.$disconnect());
