#!/usr/bin/env bun
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const log = (s = "") => console.log(s);
async function main() {
  const { runMktSiteRequestsGoldenSync } = await import("../../src/lib/integrations/melketun/mkt-owner-golden");
  const r = await runMktSiteRequestsGoldenSync(db, { source: "manual" });
  log(`state=${r.state} · ${r.detail}`);
  await db.$disconnect();
}
main().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
