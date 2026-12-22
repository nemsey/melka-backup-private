/**
 * DIR-MKT-EXTRACT-GO-003 · فاز ۷ — نخستین اجرای کار پایش (دستور: «اولین اجرا: اکنون»)
 * اجرا: bun scripts/mkt-extract-go/phase7-first-run.ts
 */
import { PrismaClient } from "@prisma/client";
import { runMtbWatchJob } from "../../src/lib/melk-api/mtb-watch";

const db = new PrismaClient();

async function main() {
  const report = await runMtbWatchJob(db);
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("FAIL:", e); process.exit(1); }).finally(() => db.$disconnect());
