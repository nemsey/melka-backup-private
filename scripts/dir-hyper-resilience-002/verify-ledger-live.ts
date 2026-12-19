// DIR-HYPER-RESILIENCE-002 — راستی‌آزمایی زنجیرهٔ دفتر کل روی DB تولید
import { applyPlatformEnvFallbacks } from "@/lib/platform-env";
applyPlatformEnvFallbacks();
const { db } = await import("@/lib/db");
const { verifySyncLedger } = await import("@/lib/integrations/jahat/sync-ledger");
const chains = await verifySyncLedger(db);
console.log(JSON.stringify(chains, null, 2));
await db.$disconnect?.();
process.exit(0);
