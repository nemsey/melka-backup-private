#!/usr/bin/env bun
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  const { writeFileSync } = await import("node:fs");
  const UA = { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36" };
  const r = await mktFetch("https://melketun.com/getPropertyRequests/2", { headers: UA, redirect: "manual", timeoutMs: 40000 });
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/site-getPropertyRequests-2.html", r.text, "utf8");
  console.log("saved", r.status, r.text.length);
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
