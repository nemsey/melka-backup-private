// وارسی پس از ترمیم DIR-TOKEN-STABLE-001 — کارت‌ها باید «متصل» باشند
import { readDeptTokenStatuses } from "../src/lib/integrations/jahat/dept-token-connect";
async function main() {
  const statuses = await readDeptTokenStatuses();
  for (const s of statuses) console.log(`${s.key}: state=${s.state} refresh=${s.hasRefreshToken} horizon=${s.horizonIso?.slice(0, 10)}`);
}
main();
