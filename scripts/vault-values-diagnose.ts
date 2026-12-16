/** شکل ادعاهای همهٔ مقادیر خزانه (کوکی + localStorage) — بدون چاپ راز */
import { readMotherSession } from "../src/lib/integrations/jahat/session-vault";

function jwtInfo(v: string | undefined | null): string {
  if (!v) return "(null)";
  const parts = String(v).split(".");
  if (parts.length !== 3) return `nonJWT len=${String(v).length} prefix=${String(v).slice(0, 8)}…`;
  try {
    const c = JSON.parse(Buffer.from(parts[1], "base64").toString("utf8"));
    const safe: Record<string, unknown> = {};
    for (const k of Object.keys(c)) if (!/phone|mobile|name/i.test(k)) safe[k] = c[k];
    return `JWT len=${String(v).length} claims=${JSON.stringify(safe)}`;
  } catch { return `badJWT len=${String(v).length}`; }
}

for (const dept of ["kalanshahr", "royalmelk", "azarmelk", "tabriz"] as const) {
  const s = await readMotherSession(null, dept);
  console.log(`\n===== ${dept} =====`);
  if (!s) { console.log("  (no vault session)"); continue; }
  for (const c of s.cookies) console.log(`  cookie ${c.name}@${c.domain} expires=${c.expires} → ${jwtInfo(c.value)}`);
  for (const [k, v] of Object.entries(s.localStorage)) {
    if (k === "__malak_connect") { console.log(`  ls ${k} = ${String(v).slice(0, 100)}`); continue; }
    console.log(`  ls ${k} → ${jwtInfo(v)}`);
  }
  console.log(`  material.token → ${jwtInfo(s.token)}`);
}
process.exit(0);
