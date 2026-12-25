#!/usr/bin/env bun
/** فاز ۱ · پیوست — ساختارکاوی عمیق دو استخر کلیدی برای تصمیم M1/M2 */
import { Database } from "bun:sqlite";
import { createDecipheriv, createHash } from "node:crypto";

const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
const row = db.query("SELECT payloadEnc FROM DepartmentSession WHERE department = ?").get("kalanshahr") as any;
const key = createHash("sha256").update("arm-token-enc:" + process.env.MELK_TOKEN_KEY).digest();
const buf = Buffer.from(row.payloadEnc, "base64");
const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
d.setAuthTag(buf.subarray(12, 28));
const material = JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
db.close();
const token = material.token as string;

const API = "https://api.kalanshahr.com";

async function get(path: string): Promise<any> {
  const res = await fetch(API + path, { headers: { Accept: "application/json", Authorization: "Bearer " + token } });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

// ۱) ردیف کامل estate/getList (authed)
const list = await get("/api/v1/estate/getList?page=1&limit=2");
const rows = list.body?.data ?? list.body;
if (Array.isArray(rows) && rows.length) {
  const r: any = rows[0];
  console.log("=== estate/getList row (ALL keys) ===");
  console.log("keys:", Object.keys(r).join(", "));
  const own = r.ownerships ?? r.owners ?? null;
  console.log("ownerships:", JSON.stringify(own, null, 1)?.slice(0, 600));
  for (const k of ["id", "title", "approximateAddress", "address", "status", "findBy", "createdAt", "user", "advisor", "customer", "estateCode", "code"]) {
    const v = r[k];
    if (v !== undefined && v !== null) console.log("  " + k + ":", JSON.stringify(v)?.slice(0, 250));
  }
}

// ۲) جزئیات عمومی public/estate/{uuid}
const pubList = await get("/api/v1/public/estate/search?page=1&limit=2");
const pubRows = pubList.body?.data?.estates ?? pubList.body?.data ?? pubList.body;
if (Array.isArray(pubRows) && pubRows.length) {
  const first: any = pubRows[0];
  const uuid = first.id ?? first.uuid;
  console.log("\n=== public/estate/search row keys ===");
  console.log("keys:", Object.keys(first).join(", "));
  console.log("uuid:", uuid);
  const detail = await get("/api/v1/public/estate/" + uuid);
  const dd = detail.body?.data ?? detail.body;
  console.log("\n=== public/estate detail, status=" + detail.status + " ===");
  console.log("keys:", Object.keys(dd ?? {}).join(", "));
  console.log(JSON.stringify(dd, null, 1).slice(0, 2600));
} else {
  console.log("public search shape:", JSON.stringify(pubRows)?.slice(0, 300));
}
