import { PrismaClient } from "@prisma/client";
import { decryptSecret } from "../../src/lib/auth/crypto";
import { armCall } from "../../src/lib/melk-api/client";
import { getMelkApiConfig } from "../../src/lib/melk-api/config";
const db = new PrismaClient();
const vault = await db.armConnection.findFirst({ where: { ownerKey: "master" } });
const token = vault?.tokenEnc ? decryptSecret(vault.tokenEnc) : null!;
for (const limit of [50, 200]) {
  const t0 = Date.now();
  try {
    const res = await armCall<unknown>({ path: "properties/list", baseUrl: getMelkApiConfig().armApiBase, token, query: { page: 1, limit }, timeoutMs: 60_000, maxRetries: 0 });
    const d = (res as { data?: Record<string, unknown> }).data ?? {};
    const list = (d.list ?? []) as unknown[];
    console.log(`limit=${limit}: OK in ${Math.round((Date.now()-t0)/1000)}s · rows=${list.length} · count=${d.count}`);
    if (Array.isArray(list) && list.length > 0) {
      const st = Array.isArray((list[0] as Record<string, unknown>).status) ? ((list[0] as Record<string, unknown>).status as Array<Record<string, unknown>>)[0] : null;
      console.log(`  status[0].date:`, JSON.stringify(st?.date));
    }
  } catch (e) {
    console.error(`limit=${limit}: FAIL after ${Math.round((Date.now()-t0)/1000)}s:`, e instanceof Error ? e.message.slice(0, 200) : e);
  }
}
await db.$disconnect();
