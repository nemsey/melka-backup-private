// probe-login.cjs — آزمون مستقیم اعتبارنامه‌های ثبت‌شدهٔ مالک (بدون چاپ هیچ رازی)
// فقط نتیجهٔ HTTP و ورود را گزارش می‌کند.
const fs = require("fs");
const crypto = require("crypto");
const Database = require("better-sqlite3");

// کلید خزانه از .env.local (در حافظه — هرگز چاپ نمی‌شود)
const envLocal = fs.readFileSync("/home/z/my-project/.env.local", "utf8");
const m = envLocal.match(/^MELK_TOKEN_KEY=(.+)$/m);
if (!m) { console.log("MELK_TOKEN_KEY در .env.local نیست"); process.exit(1); }
const secret = m[1].trim().replace(/^["']|["']$/g, "");
const vaultKey = crypto.createHash("sha256").update(`dept-cred-enc:${secret}`, "utf8").digest();

function decrypt(payload) {
  try {
    const buf = Buffer.from(payload, "base64");
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const d = crypto.createDecipheriv("aes-256-gcm", vaultKey, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch { return null; }
}

const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
const creds = {};
for (const r of db.prepare("SELECT department, username, encSecret, secretKind FROM DepartmentCredential").all()) {
  creds[r.department] = { username: r.username, secret: decrypt(r.encSecret), kind: r.secretKind };
}
db.close();
console.log("vault rows:", Object.keys(creds).join(","), "| decrypt ok:", Object.entries(creds).map(([k, v]) => `${k}:${v.secret ? "yes" : "NO"}`).join(" "));

const DEPTS = {
  kalanshahr: "https://api.kalanshahr.com",
  royalmelk: "https://api.royalmelk.com",
  azarmelk: "https://api.azarmelk.com",
};

async function probeV2Login(key, username, password) {
  try {
    const res = await fetch(`${DEPTS[key]}/api/v1/user/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ phoneNumber: username, password }),
    });
    const payload = await res.json().catch(() => null);
    const token = payload?.accessToken ?? payload?.data?.accessToken ?? null;
    console.log(`${key} login: HTTP ${res.status} — message: ${payload?.message ?? "(none)"} — token: ${token ? "GOT (len " + token.length + ")" : "none"}`);
    return token;
  } catch (e) { console.log(`${key} login: NETWORK ERROR ${e.message}`); return null; }
}

async function probeV1Auth(key, token, path) {
  try {
    const res = await fetch(`${DEPTS[key]}${path}?page=1&limit=3`, {
      headers: { Accept: "application/json", Authorization: token },
    });
    const text = await res.text();
    let j = null; try { j = JSON.parse(text); } catch {}
    console.log(`${key} ${path}: HTTP ${res.status} — ${j?.message ?? text.slice(0, 120).replace(/\s+/g, " ")}`);
    if (res.ok && Array.isArray(j?.data)) {
      console.log(`  rows: ${j.data.length} · meta: ${JSON.stringify(j.meta ?? {})}`);
      if (j.data[0]) console.log(`  row[0] keys: ${Object.keys(j.data[0]).join(",")}`);
      if (j.data[0]) {
        const s = JSON.stringify(j.data[0]);
        console.log(`  row[0] sample (owners may contain PII — truncated): ${s.slice(0, 400)}`);
      }
    }
    return j;
  } catch (e) { console.log(`${key} ${path}: NETWORK ERROR ${e.message}`); return null; }
}

(async () => {
  // ۱) کلانشهر/رویال‌ملک — ورود v2
  if (creds.kalanshahr?.secret) {
    const t = await probeV2Login("kalanshahr", creds.kalanshahr.username, creds.kalanshahr.secret);
    if (t) {
      // آزمون رجیستری مالک + مسیر درخواست با توکن
      await probeV1Auth("kalanshahr", `Bearer ${t}`, "/api/v1/user/owner/getList");
    }
  }
  if (creds.royalmelk?.secret) {
    const t = await probeV2Login("royalmelk", creds.royalmelk.username, creds.royalmelk.secret);
    if (t) await probeV1Auth("royalmelk", `Bearer ${t}`, "/api/v1/user/owner/getList");
  }
  // ۲) آذرملک — توکن خام v1
  if (creds.azarmelk?.secret) {
    await probeV1Auth("azarmelk", creds.azarmelk.secret, "/api/v1/admin/owner/getList");
    await probeV1Auth("azarmelk", creds.azarmelk.secret, "/api/v1/admin/estate/getRequestList");
  }
})();
