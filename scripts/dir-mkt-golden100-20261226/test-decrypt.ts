#!/usr/bin/env bun
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
const db = new PrismaClient();
async function main() {
  const row = await db.departmentSession.findUnique({ where: { department: "melketun" } });
  const { decryptSecret } = await import("../../src/lib/auth/crypto");
  console.log("shell key present:", !!process.env.MELK_TOKEN_KEY, "len:", (process.env.MELK_TOKEN_KEY ?? "").length);
  let plain = process.env.MELK_TOKEN_KEY ? decryptSecret(row!.payloadEnc!) : null;
  if (!plain) {
    // try .env.local key
    const local = readFileSync("/home/z/my-project/.env.local", "utf8").match(/^MELK_TOKEN_KEY=(.*)$/m)![1].trim();
    process.env.MELK_TOKEN_KEY = local;
    console.log("retrying with .env.local key, len:", local.length);
    plain = decryptSecret(row!.payloadEnc!);
  }
  console.log("decrypt ok:", !!plain);
  if (plain) {
    const p = JSON.parse(plain) as Record<string, unknown>;
    console.log("kind:", p.kind, "| username:", p.username ? String(p.username) : "NO", "| password:", p.password ? "YES" : "NO", "| crmSession:", p.crmSession ? "YES" : "NO");
  }
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
