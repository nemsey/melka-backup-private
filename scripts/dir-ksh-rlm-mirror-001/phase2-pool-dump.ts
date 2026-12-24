#!/usr/bin/env bun
/** فاز ۲ · پیوست ۲ — dump کامل ساختار همهٔ استخرهای USER-scope (جست‌وجوی دادهٔ مالک/مشتری) */
import { Database } from "bun:sqlite";
import { createDecipheriv, createHash } from "node:crypto";

function vault(dept: string) {
  const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
  const row = db.query("SELECT payloadEnc FROM DepartmentSession WHERE department = ?").get(dept) as any;
  db.close();
  const key = createHash("sha256").update("arm-token-enc:" + process.env.MELK_TOKEN_KEY).digest();
  const buf = Buffer.from(row.payloadEnc, "base64");
  const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
}

async function refresh(dept: string, base: string): Promise<string | null> {
  const m = vault(dept);
  const rt = m.localStorage?.refreshToken;
  const res = await fetch(base + "/api/v1/user/requestNewAccessTokenWithRefreshToken", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: rt }),
  }).catch(() => null);
  if (!res || !res.ok) return m.token ?? null;
  const env = (await res.json().catch(() => null)) as any;
  const at = env?.data?.accessToken ?? env?.accessToken;
  if (at) {
    // ذخیرهٔ تازه در خزانه
    const db = new Database("/home/z/my-project/db/custom.db");
    db.exec("PRAGMA busy_timeout = 8000");
    const row = db.query("SELECT payloadEnc FROM DepartmentSession WHERE department = ?").get(dept) as any;
    const key = createHash("sha256").update("arm-token-enc:" + process.env.MELK_TOKEN_KEY).digest();
    const buf = Buffer.from(row.payloadEnc, "base64");
    const dc = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
    dc.setAuthTag(buf.subarray(12, 28));
    const material = JSON.parse(Buffer.concat([dc.update(buf.subarray(28)), dc.final()]).toString("utf8"));
    material.token = at;
    material.localStorage = { ...(material.localStorage ?? {}), accessToken: at, token: at, refreshToken: env?.data?.refreshToken ?? env?.refreshToken ?? rt };
    // re-encrypt
    const iv = Buffer.from(Array.from({ length: 12 }, () => Math.floor(Math.random() * 256)));
    const c = (await import("node:crypto")).createCipheriv("aes-256-gcm", key, iv);
    const data = Buffer.concat([c.update(Buffer.from(JSON.stringify(material), "utf8")), c.final()]);
    const payloadEnc = Buffer.concat([iv, c.getAuthTag(), data]).toString("base64");
    db.query("UPDATE DepartmentSession SET payloadEnc = ?, obtainedAt = ? WHERE department = ?").run(payloadEnc, Date.now(), dept);
    db.close();
    return at as string;
  }
  return m.token ?? null;
}

async function dump(base: string, path: string, token: string, label: string) {
  const res = await fetch(base + path, { headers: { Accept: "application/json", Authorization: "Bearer " + token } }).catch(() => null);
  if (!res) { console.log(`  ERR ${label}`); return; }
  const body = (await res.json().catch(() => null)) as any;
  const data = body?.data ?? body;
  if (Array.isArray(data) && data.length) {
    console.log(`  ${res.status} ${label} rows=${data.length}`);
    console.log(`    keys: ${Object.keys(data[0]).join(", ")}`);
    console.log(`    row0: ${JSON.stringify(data[0], null, 0)?.slice(0, 700)}`);
  } else if (data && typeof data === "object") {
    console.log(`  ${res.status} ${label} obj keys=${Object.keys(data).slice(0, 20).join(",")}`);
    console.log(`    dump: ${JSON.stringify(data)?.slice(0, 500)}`);
  } else {
    console.log(`  ${res.status} ${label} rows=${Array.isArray(data) ? data.length : "obj-empty"}`);
  }
}

for (const [dept, base] of [["kalanshahr", "https://api.kalanshahr.com"], ["royalmelk", "https://api.royalmelk.com"]] as const) {
  console.log(`\n═══ ${dept} — dump استخرهای USER-scope ═══`);
  const t = await refresh(dept, base);
  if (!t) { console.log("  توکن غایب"); continue; }
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  for (const [path, label] of [
    ["/api/v1/property/getList?page=1&limit=3", "property/getList"],
    ["/api/v1/property/getGroupList?page=1&limit=3", "property/getGroupList"],
    ["/api/v1/note/getList?page=1&limit=3", "note/getList"],
    ["/api/v1/label/getList?page=1&limit=3", "label/getList"],
    ["/api/v1/estate/getList?page=1&limit=1", "estate/getList (ردیف کامل)"],
    ["/api/v1/estate/searchMeta", "estate/searchMeta"],
    ["/api/v1/public/estate/recent?page=1&limit=2", "public/estate/recent"],
  ] as Array<[string, string]>) {
    await dump(base, path, t, label);
    await sleep(3000);
  }
}
