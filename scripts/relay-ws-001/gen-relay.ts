/**
 * scripts/relay-ws-001/gen-relay.ts — مولد اسکریپت رله برای هارنس E2E (نسل U)
 * قانون ۱۶: خروجی عین buildRelayScript تولیدی است — هیچ مقداری جعل نمی‌شود.
 * اجرا: bun scripts/relay-ws-001/gen-relay.ts <serverUrl> <outPath> [deviceId] [secret]
 */
import { buildRelayScript } from "../../src/lib/melk-api/relay-script";
import { writeFileSync } from "fs";

const [serverUrl, outPath, deviceId, secret] = process.argv.slice(2);
if (!serverUrl || !outPath) {
  console.error("کاربرد: bun gen-relay.ts <serverUrl> <outPath> [deviceId] [secret]");
  process.exit(1);
}
const script = buildRelayScript({
  serverUrl,
  deviceId: deviceId ?? "e2e-test-device",
  deviceSecret: secret ?? "e2e-test-secret-0123456789abcdef",
  altServerUrl: "",
});
writeFileSync(outPath, script, "utf8");
console.log(`OK ${outPath} (${script.length} bytes)`);
