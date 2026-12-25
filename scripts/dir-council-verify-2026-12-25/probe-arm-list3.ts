import { PrismaClient } from "@prisma/client";
import { decryptSecret } from "../../src/lib/auth/crypto";
import { armCall } from "../../src/lib/melk-api/client";
import { getMelkApiConfig } from "../../src/lib/melk-api/config";
const db = new PrismaClient();
const t0 = Date.now();
const vault = await db.armConnection.findFirst({ where: { ownerKey: "master" } });
const token = vault?.tokenEnc ? decryptSecret(vault.tokenEnc) : null;
console.log("token:", token ? "ok" : "none");
try {
  const res = await armCall<unknown>({ path: "properties/list", baseUrl: getMelkApiConfig().armApiBase, token: token!, query: { page: 1, limit: 2 }, timeoutMs: 60_000, maxRetries: 1 });
  const d = (res as { data?: Record<string, unknown> }).data ?? {};
  console.log("OK in", Math.round((Date.now()-t0)/1000), "s · count:", d.count);
} catch (e) {
  console.error("FAIL after", Math.round((Date.now()-t0)/1000), "s:", e instanceof Error ? e.message : e);
}
await db.$disconnect();
