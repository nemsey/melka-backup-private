/**
 * DIR-RELAY-WEBSOCKET-001 — مولد اسکریپت رله برای هارنس E2E
 * ----------------------------------------------------------
 * اسکریپت رله را با پیکربندی دلخواه (سرور آزمون محلی) تولید می‌کند.
 * اجرا: bun scripts/relay-ws-001/gen-relay.ts <serverUrl> <outPath> [deviceId] [secret]
 * قانون ۱۶: هیچ مقداری جعل نمی‌شود — خروجی عین buildRelayScript تولیدی است.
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
