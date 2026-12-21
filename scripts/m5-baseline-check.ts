// بازتولید گ-۵-۲۰ روی DB پیش از اصلاح (بکاپ) — پاس می‌شد یا نه؟
import { PrismaClient } from "@prisma/client";
import { MatchingEngine } from "@/core/matching";

async function run(dbPath: string, label: string) {
  const real = new PrismaClient({ datasources: { db: { url: `file:${dbPath}` } } });
  const engine = new MatchingEngine({ db: real as never, tier: 3 });
  const requests = await real.requestRecord.findMany({
    where: { status: { in: ["سرنخ", "فرصت", "در انتظار تایید", "در انتظار معامله", "ready"] }, title: { contains: "خرید" } },
    select: { id: true },
    orderBy: { updatedAt: "desc" },
    take: 80,
  });
  let matched = 0;
  for (const r of requests) {
    if (matched >= 5) break;
    const res = await engine.matchRequestToListings(r.id);
    if (res.candidates.length > 0) matched += 1;
  }
  console.log(`${label}: requests=${requests.length} matched=${matched} → ${matched >= 5 ? "PASS" : "FAIL"}`);
  await real.$disconnect();
}

await run("/home/z/my-project/db/custom.db.bak-dir-mkt-expert-branch-purge-001", "پیش از اصلاح (بکاپ)");
await run("/home/z/my-project/db/custom.db", "پس از اصلاح (فعلی)");
process.exit(0);
