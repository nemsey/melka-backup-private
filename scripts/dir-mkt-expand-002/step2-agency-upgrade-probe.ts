/**
 * DIR-MKT-EXPAND-002 · گام دوم — ارتقای سشن کلانشهر/رویال‌ملک از پلتفرم مادر:
 * فرضیه: توکن پیش‌احراز (فقط phoneNumber) با «auth/agencies → auth/switch» پلتفرم
 * به توکن کامل (userId + accessPerms) ارتقا می‌یابد — عین جریان خود پنل‌ها.
 * پروب همهٔ سه دپارتمان روی پلتفرم jahatCRM + پروب مستقیم روی api خود دو سامانه.
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

interface Res { label: string; status: number; body: string }

async function call(base: string, path: string, method: string, token: string, body?: unknown): Promise<Res> {
  const label = `${base.replace("https://", "")}${path} [${method}]`;
  try {
    const r = await fetch(`${base}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "X-Site-Token": token,
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const text = (await r.text()).slice(0, 900);
    return { label, status: r.status, body: text };
  } catch (e) {
    return { label, status: 0, body: `NET ${String(e).slice(0, 60)}` };
  }
}

const results: Res[] = [];
for (const key of ["kalanshahr", "royalmelk", "azarmelk"] as const) {
  const s = await readMotherSession(null, key).catch(() => null);
  if (!s || !s.token) {
    console.log(`[${key}] no vault session/token`);
    continue;
  }
  const t = s.token;
  console.log(`\n===== ${key} =====`);
  // ۱) پلتفرم مادر — آژانس‌های این حساب
  const ag = await call("https://app.jahatcrm.ir", "/api/v1/platform/auth/agencies", "GET", t);
  results.push(ag); console.log(`${ag.status} platform/auth/agencies → ${ag.body.slice(0, 240)}`);
  if (ag.status !== 200) {
    const ag2 = await call("https://app.jahatcrm.ir", "/api/v1/platform/auth/agencies", "POST", t, {});
    results.push(ag2); console.log(`${ag2.status} POST platform/auth/agencies → ${ag2.body.slice(0, 240)}`);
  }
  // ۲) پروفایل پلتفرمی
  const me = await call("https://app.jahatcrm.ir", "/api/v1/user/profile", "GET", t);
  results.push(me); console.log(`${me.status} platform/user/profile → ${me.body.slice(0, 160)}`);
  // ۳) api خود سامانه — آیا لهجهٔ agencies دارد؟
  const bases: Record<string, string> = {
    kalanshahr: "https://api.kalanshahr.com",
    royalmelk: "https://api.royalmelk.com",
    azarmelk: "https://api.azarmelk.com",
  };
  const ownAg = await call(bases[key], "/api/v1/user/auth/agencies", "GET", t);
  results.push(ownAg); console.log(`${ownAg.status} ${key}/user/auth/agencies → ${ownAg.body.slice(0, 160)}`);
  const ownAg2 = await call(bases[key], "/api/v1/auth/agencies", "GET", t);
  results.push(ownAg2); console.log(`${ownAg2.status} ${key}/auth/agencies → ${ownAg2.body.slice(0, 160)}`);
}

const { writeFileSync } = await import("node:fs");
writeFileSync("/home/z/my-project/scripts/dir-mkt-expand-002/step2-agency-upgrade-probe.json", JSON.stringify(results, null, 2), "utf8");
console.log("\nsaved → scripts/dir-mkt-expand-002/step2-agency-upgrade-probe.json");
process.exit(0);
