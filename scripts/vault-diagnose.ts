/**
 * DIR-TOKEN-EXTRACT-001 — تشخیص خزانهٔ سشن مادر (بدون چاپ هیچ راز/توکنی)
 * فقط شکل داده: تعداد کوکی، نام کلیدهای localStorage، وجود توکن، ادعای exp توکن JWT.
 */
import { Database } from "bun:sqlite";
import { createDecipheriv, createHash } from "crypto";

const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
const rows = db.query("SELECT department, via, obtainedAt, expiresAt, payloadEnc FROM DepartmentSession").all() as any[];

console.log("MELK_TOKEN_KEY present in env:", Boolean(process.env.MELK_TOKEN_KEY));

function tryDecrypt(payloadEnc: string): any | null {
  for (const keyEnv of [process.env.MELK_TOKEN_KEY, process.env.MELK_TOKEN_KEY_LOCAL].filter(Boolean) as string[]) {
    for (const salt of ["arm-token-enc:"]) {
      try {
        const key = createHash("sha256").update(`${salt}${keyEnv}`).digest();
        const buf = Buffer.from(payloadEnc, "base64");
        const iv = buf.subarray(0, 12);
        const tag = buf.subarray(12, 28);
        const data = buf.subarray(28);
        const d = createDecipheriv("aes-256-gcm", key, iv);
        d.setAuthTag(tag);
        const dec = Buffer.concat([d.update(data), d.final()]).toString("utf8");
        return { parsed: JSON.parse(dec), saltUsed: salt };
      } catch { /* try next */ }
    }
  }
  return null;
}

for (const r of rows) {
  console.log(`\n===== ${r.department} (via=${r.via}) obtained=${new Date(r.obtainedAt).toISOString()} expires=${new Date(r.expiresAt).toISOString()} =====`);
  const dec = tryDecrypt(r.payloadEnc);
  if (!dec) { console.log("  DECRYPT FAILED with current env key"); continue; }
  const p = dec.parsed;
  console.log(`  v=${p.v} cookies=${(p.cookies ?? []).length} [${(p.cookies ?? []).map((c: any) => `${c.name}@${c.domain}`).slice(0, 6).join(", ")}]`);
  console.log(`  localStorage keys: ${Object.keys(p.localStorage ?? {}).slice(0, 12).join(", ") || "(empty)"}`);
  console.log(`  token: ${p.token ? `present (${String(p.token).length} chars)` : "null"}`);
  if (p.token && String(p.token).split(".").length === 3) {
    try {
      const claims = JSON.parse(Buffer.from(String(p.token).split(".")[1], "base64").toString("utf8"));
      const safe: Record<string, unknown> = {};
      for (const k of ["exp", "iat", "nbf", "iss", "aud", "roles", "role", "mobileNumber", "phoneNumber"]) if (claims[k] !== undefined) safe[k] = claims[k];
      console.log(`  token JWT claims (safe): ${JSON.stringify(safe)}`);
      if (claims.exp) console.log(`  token exp: ${new Date(claims.exp * 1000).toISOString()}`);
    } catch { console.log("  token JWT claims: unparseable"); }
  }
  console.log(`  persistentKeys: ${(p.persistentKeys ?? []).map((k: any) => `${k.name}@${k.origin}`).join(", ") || "(none)"}`);
}
db.close();
