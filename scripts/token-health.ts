// وضعیت زندهٔ توکن‌های دپارتمانی — افق، تمدید، بریکر
async function main() {
  const { readDeptTokenStatuses, readDeptDiscoveryState } = await import("../src/lib/integrations/jahat/dept-token-connect");
  const { readMotherSessionStatus } = await import("../src/lib/integrations/jahat/session-vault");
  const statuses = await readDeptTokenStatuses();
  for (const s of statuses) {
    const disc = await readDeptDiscoveryState(s.key === "kalanshahr" ? "kalanshahr" : s.key === "royalmelk" ? "royalmelk" : "azarmelk").catch(() => null);
    console.log(`${s.key}: state=${s.state} refresh=${s.hasRefreshToken} horizon=${s.horizonIso} obtained=${s.obtainedAtIso} via=${s.via}`);
    console.log(`   discovery: ${disc?.state} — ${(disc?.detail ?? "").slice(0, 110)} @${disc?.updatedAt}`);
  }
  const mother = await readMotherSessionStatus().catch(() => null);
  console.log("tabriz mother:", mother ? JSON.stringify(mother).slice(0, 220) : null);
  // بریکرها
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient();
  const brs = await db.departmentCircuitBreaker.findMany();
  for (const b of brs) console.log(`breaker ${b.department}: state=${b.state} failures=${b.consecutiveFailures} openUntil=${b.openedUntil?.toISOString?.() ?? b.openedUntil}`);
  await db.$disconnect();
}
main();
