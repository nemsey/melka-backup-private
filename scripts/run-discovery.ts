/**
 * DIR-TOKEN-EXTRACT-001 — اجرای مستقیم موتور کشف (مالک M1 + درخواست M2)
 * برای دپارتمان‌های با سشن مادرِ فعال در خزانه.
 * استفاده: bun scripts/run-discovery.ts <deptKey> [deptKey2 ...]
 */
import { runJahatOwnerDiscovery } from "../src/lib/integrations/jahat/owner-discovery";

const deptKeys = process.argv.slice(2);
if (deptKeys.length === 0) {
  console.error("usage: bun scripts/run-discovery.ts <deptKey> [deptKey2 ...]  (kalanshahr|royalmelk|azarmelk|tabriz)");
  process.exit(1);
}

for (const key of deptKeys) {
  const t0 = Date.now();
  console.log(`\n===== DISCOVERY ${key} — start ${new Date().toISOString()} =====`);
  try {
    const res = await runJahatOwnerDiscovery(null, key, { source: "manual" });
    console.log(JSON.stringify(res, null, 2));
  } catch (err) {
    console.error(`${key} FAILED:`, err instanceof Error ? err.message : String(err));
  }
  console.log(`===== ${key} done in ${Date.now() - t0}ms =====`);
}
process.exit(0);
