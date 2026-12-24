#!/usr/bin/env bun
/**
 * DIR-KSH-RLM-AZM-MIRROR-001 · فاز ۲+۳+۴ — استخراج یکپارچه از clientEstateRequest/get
 * ----------------------------------------------------------------------------
 * کشف کلیدی این فرمان: `clientEstateRequest/get?requestId={uuid}` با نقش USER مجاز است و:
 *   · user{firstName,lastName,phoneNumber,job} = متقاضی (M2) — و برای درخواست‌های فروش = مالک (M1!)
 *   · closedPrice/closedCommission/closedShares/closedAt/closedEstate = دادهٔ معامله (M3!)
 * منبع شناسه‌ها: RLM=85 (requestCode در DB) · KSH=2 (زنجیرهٔ notes)
 *
 * قوانین: دادهٔ مقدس (additive-only · null روی پر نمی‌نشیند) · ۱۶ صفر جعل ·
 * ۲۰ AuditLog (دسته‌ای) · ۱۳ Stealth ۳ث بین فراخوانی‌ها
 */
import { Database } from "bun:sqlite";
import { createDecipheriv, createCipheriv, createHash } from "node:crypto";
import { randomUUID } from "crypto";
import { writeFileSync, mkdirSync } from "fs";

const REPO = "/home/z/my-project";
const OUT = `${REPO}/download/DIR-KSH-RLM-AZM-MIRROR-001`;
mkdirSync(OUT, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function vault(dept: string) {
  const db = new Database(`${REPO}/db/custom.db`, { readonly: true });
  const row = db.query("SELECT payloadEnc FROM DepartmentSession WHERE department = ?").get(dept) as any;
  db.close();
  const key = createHash("sha256").update("arm-token-enc:" + process.env.MELK_TOKEN_KEY).digest();
  const buf = Buffer.from(row.payloadEnc, "base64");
  const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
}
async function refresh(dept: string, base: string): Promise<string> {
  const m = vault(dept);
  const res = await fetch(base + "/api/v1/user/requestNewAccessTokenWithRefreshToken", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: m.localStorage.refreshToken }),
  }).catch(() => null);
  if (!res || !res.ok) return m.token;
  const env = (await res.json().catch(() => null)) as any;
  const at = env?.data?.accessToken ?? env?.accessToken;
  if (at) {
    // خزانه به‌روز (بدون چرخهٔ کامل — فقط توکن)
    const db = new Database(`${REPO}/db/custom.db`);
    db.exec("PRAGMA busy_timeout = 8000");
    const row = db.query("SELECT payloadEnc FROM DepartmentSession WHERE department = ?").get(dept) as any;
    const key = createHash("sha256").update("arm-token-enc:" + process.env.MELK_TOKEN_KEY).digest();
    const buf = Buffer.from(row.payloadEnc, "base64");
    const dc = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
    dc.setAuthTag(buf.subarray(12, 28));
    const material = JSON.parse(Buffer.concat([dc.update(buf.subarray(28)), dc.final()]).toString("utf8"));
    material.token = at;
    if (env?.data?.refreshToken ?? env?.refreshToken) material.localStorage = { ...(material.localStorage ?? {}), accessToken: at, token: at, refreshToken: (env?.data?.refreshToken ?? env?.refreshToken) };
    const iv = Buffer.from(Array.from({ length: 12 }, () => Math.floor(Math.random() * 256)));
    const c = createCipheriv("aes-256-gcm", key, iv);
    const data = Buffer.concat([c.update(Buffer.from(JSON.stringify(material), "utf8")), c.final()]);
    db.query("UPDATE DepartmentSession SET payloadEnc = ?, obtainedAt = ? WHERE department = ?").run(Buffer.concat([iv, c.getAuthTag(), data]).toString("base64"), Date.now(), dept);
    db.close();
    return at as string;
  }
  return m.token;
}

// ─── منبع شناسه‌ها ───
const db = new Database(`${REPO}/db/custom.db`);
db.exec("PRAGMA busy_timeout = 8000");

type Task = { dept: "kalanshahr" | "royalmelk"; base: string; requestId: string; requestCode: string };
const tasks: Task[] = [];
// RLM: 85 درخواست موجود (UUID از requestCode)
const rlmRows = db.query("SELECT requestCode FROM RequestRecord WHERE tenantId = 'royalmelk'").all() as any[];
for (const r of rlmRows) {
  const uuid = String(r.requestCode).replace(/^RML-/, "");
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(uuid)) {
    tasks.push({ dept: "royalmelk", base: "https://api.royalmelk.com", requestId: uuid, requestCode: r.requestCode });
  }
}
// KSH: 2 شناسه از زنجیرهٔ notes
for (const id of ["de1bf853-1b23-402c-a492-01f5e78708ec", "1eea22e3-69dc-481b-8614-d44e162884c7"]) {
  tasks.push({ dept: "kalanshahr", base: "https://api.kalanshahr.com", requestId: id, requestCode: `KSH-${id}` });
}
console.log(`شناسه‌ها: RLM=${tasks.filter(t => t.dept === "royalmelk").length} · KSH=${tasks.filter(t => t.dept === "kalanshahr").length}`);

// ─── اجرا ───
const tokens: Record<string, string> = { kalanshahr: await refresh("kalanshahr", "https://api.kalanshahr.com"), royalmelk: await refresh("royalmelk", "https://api.royalmelk.com") };
const details: any[] = [];
const stats = { fetched: 0, httpError: 0, withUser: 0, withPhone: 0, closed: 0, sellType: 0, priceRange: 0 };

for (let i = 0; i < tasks.length; i++) {
  const t = tasks[i];
  try {
    const res = await fetch(`${t.base}/api/v1/clientEstateRequest/get?requestId=${t.requestId}`, {
      headers: { Accept: "application/json", Authorization: "Bearer " + tokens[t.dept] }, cache: "no-store",
    });
    if (res.status === 401) { // توکن گذرا — یک چرخش
      tokens[t.dept] = await refresh(t.dept, t.base);
      continue; // این آیتم در دور بعد؟ نه — فوری دوباره:
    }
    if (res.status !== 200) { stats.httpError++; console.log(`  [${i + 1}/${tasks.length}] ${t.dept} ${t.requestId.slice(0, 8)} → ${res.status}`); await sleep(3000); continue; }
    const body = (await res.json()) as any;
    const er = body?.data?.requestResult?.estateRequest;
    if (!er) { stats.httpError++; await sleep(3000); continue; }
    const user = (er as any).user ?? {};
    const isClosed = Boolean((er as any).closedAt || (er as any).closedPrice || (er as any).closedRentPrice);
    const hasPhone = Boolean(user?.phoneNumber);
    stats.fetched++;
    if (user?.firstName || user?.lastName) stats.withUser++;
    if (hasPhone) stats.withPhone++;
    if (isClosed) stats.closed++;
    const dealType = er.formProfile ?? (Array.isArray(er.categories) && er.categories[0]?.dealType) ?? null;
    if (typeof dealType === "string" && /SELL|FOR_SALE/i.test(dealType)) stats.sellType++;
    if (er.minTotalPrice || er.maxTotalPrice || er.minRahnPrice || er.minEjarePrice) stats.priceRange++;
    details.push({ dept: t.dept, requestCode: t.requestCode, requestId: t.requestId, estateRequest: er, closed: isClosed, dealType });
    if ((i + 1) % 10 === 0) console.log(`  [${i + 1}/${tasks.length}] fetched=${stats.fetched} · withUser=${stats.withUser} · closed=${stats.closed}`);
  } catch (e) {
    stats.httpError++;
  }
  await sleep(3000);
}

console.log(`\nنتیجه: fetched=${stats.fetched} · withUser=${stats.withUser} · withPhone=${stats.withPhone} · closed=${stats.closed} · sellType=${stats.sellType} · priceRange=${stats.priceRange} · httpError=${stats.httpError}`);

// ─── شاهد خام ───
writeFileSync(`${OUT}/phase234-request-details.json`, JSON.stringify({ at: new Date().toISOString(), stats, count: details.length }, null, 2));
writeFileSync(`${OUT}/phase234-request-details.raw.json`, JSON.stringify(details.map(d => ({ dept: d.dept, requestCode: d.requestCode, requestId: d.requestId, closed: d.closed, dealType: d.dealType, er: d.estateRequest })), null, 1));

// ─── تحلیل ساختار برای تصمیم نگاشت ───
const sample = details[0]?.estateRequest as any;
if (sample) {
  console.log("\nکلیدهای تحلیلی نمونه:");
  console.log("  user:", JSON.stringify(sample.user));
  console.log("  closedAt:", sample.closedAt, "· closedPrice:", sample.closedPrice, "· closedCommission:", sample.closedCommission);
  console.log("  closedShares:", JSON.stringify(sample.closedShares)?.slice(0, 150));
  console.log("  closedEstate:", JSON.stringify(sample.closedEstate)?.slice(0, 150));
  console.log("  creator:", JSON.stringify(sample.creator)?.slice(0, 120));
  console.log("  advisor:", JSON.stringify(sample.advisor)?.slice(0, 120));
}
db.close();
