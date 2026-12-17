/**
 * DIR-MKT-EXPAND-002 · گام اول/دوم — اجرای زندهٔ کشف هر سه دپارتمان:
 * AZM (ثبت تازه‌ترین درخواست‌ها) + KSH/RLM (صداقت role_limited + کشف مجدد).
 */
import { runJahatOwnerDiscovery } from "../../src/lib/integrations/jahat/owner-discovery";

const targets = (process.argv[2] ?? "azarmelk").split(",") as Array<"azarmelk" | "kalanshahr" | "royalmelk">;
for (const key of targets) {
  const t0 = Date.now();
  const r = await runJahatOwnerDiscovery(null, key, { source: "manual" });
  console.log(`\n[${key}] state=${r.state} ran=${r.ran}`);
  console.log(`  detail: ${r.detail.slice(0, 220)}`);
  console.log(`  endpoint: ${r.endpoint}`);
  console.log(`  ownerPatched=${r.ownerPatched}/${r.ownerCandidates} · requestWritten=${r.requestWritten}/${r.requestCandidates} · ${Date.now() - t0}ms`);
}
process.exit(0);
