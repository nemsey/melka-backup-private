#!/usr/bin/env bun
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  const row = await db.departmentSession.findUnique({ where: { department: "melketun" } });
  const { decryptSecret } = await import("../../src/lib/auth/crypto");
  const plain = decryptSecret(row!.payloadEnc!);
  console.log("decrypt ok:", !!plain);
  if (plain) {
    const p = JSON.parse(plain) as Record<string, unknown>;
    console.log("keys:", Object.keys(p).join(","));
    console.log("kind:", p.kind, "| username:", p.username ? "YES" : "NO", "| password:", p.password ? "YES" : "NO",
      "| crmSession:", p.crmSession ? "YES(" + Object.keys((p.crmSession as { cookies?: object }).cookies ?? {}).length + " cookies)" : "NO");
  }
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
