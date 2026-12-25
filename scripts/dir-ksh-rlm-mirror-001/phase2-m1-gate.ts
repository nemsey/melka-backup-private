#!/usr/bin/env bun
/**
 * DIR-KSH-RLM-AZM-MIRROR-001 · فاز ۲ — گیت کشف M1: اندپوینت‌های تک‌مالک + detail + آدرس عمیق
 * مسیرهای جایگزین فاز ۲ (عدم موفقیت فاز ۱): user/get/{id} · owner/get/{id} · estate/get relations ·
 * public website detail (HTML/JSON-LD/__NEXT_DATA__) · location (GPS) در estate/getList
 */
import { Database } from "bun:sqlite";
import { createDecipheriv, createHash } from "node:crypto";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

async function call(base: string, path: string, token: string | null) {
  const res = await fetch(base + path, {
    headers: token ? { Accept: "application/json", Authorization: "Bearer " + token } : { Accept: "application/json" },
  }).catch(() => null);
  if (!res) return { status: "ERR", body: null };
  const body = await res.json().catch(async () => ({ raw: (await res.text().catch(() => "")).slice(0, 150) }));
  return { status: res.status, body };
}

// یک estate uuid + یک ownership userId از استخر DEEP-DISCOVERY (فایل شاهد)
const samples: Record<string, { uuid: string; userId: string | null; code: string | null }> = {};
try {
  const pool = JSON.parse(await Bun.file("/home/z/my-project/download/DIR-DEEP-DISCOVERY-001/KSH-estate-pool.json").text());
  const s0 = (pool.ownerships?.sample ?? [])[0];
  if (s0) samples.kalanshahr = { uuid: s0.id, userId: s0.ownerships?.[0]?.userId ?? null, code: String(s0.estateCode ?? "") };
} catch { /* غایب */ }
console.log("نمونه‌ها:", JSON.stringify(samples));

for (const [dept, base] of [["kalanshahr", "https://api.kalanshahr.com"], ["royalmelk", "https://api.royalmelk.com"]] as const) {
  const t = vault(dept).token as string;
  const s = samples[dept];
  console.log(`\n═══ ${dept} ═══`);
  if (!s?.userId) { console.log("  نمونهٔ ownership userId یافت نشد"); continue; }

  // ۱) اندپوینت‌های تک‌مالک (path param)
  const single = [
    "/api/v1/user/get/" + s.userId,
    "/api/v1/user/getById/" + s.userId,
    "/api/v1/user/" + s.userId,
    "/api/v1/owner/get/" + s.userId,
    "/api/v1/owner/getById/" + s.userId,
    "/api/v1/user/getUser?userId=" + s.userId,
    "/api/v1/user/management/getUserById?userId=" + s.userId,
    "/api/v1/ownership/getList?userId=" + s.userId,
  ];
  for (const p of single) {
    const r = await call(base, p, t);
    const brief = r.status === 200 ? JSON.stringify(r.body?.data ?? r.body)?.slice(0, 200) : (typeof r.body === "object" ? JSON.stringify(r.body)?.slice(0, 100) : String(r.body));
    console.log(`  ${r.status} ${p.slice(0, 70)} ${brief ?? ""}`);
    await sleep(3000);
  }

  // ۲) estate detail با uuid — relations.owners?
  const det = await call(base, "/api/v1/estate/get?id=" + s.uuid, t);
  console.log(`  ${det.status} estate/get?id=uuid → ${JSON.stringify(det.body)?.slice(0, 200)}`);
  await sleep(3000);

  // ۳) estate/getList — ساختار کامل (location/customFields/ownerships) — ردیف ۱
  const list = await call(base, "/api/v1/estate/getList?page=1&limit=3", t);
  const rows = list.body?.data ?? [];
  if (Array.isArray(rows) && rows.length) {
    const r: any = rows[0];
    console.log(`  ${list.status} estate/getList → first row:`);
    console.log(`    id=${r.id} estateCode=${r.estateCode}`);
    console.log(`    approximateAddress=${JSON.stringify(r.approximateAddress)}`);
    console.log(`    location=${JSON.stringify(r.location)?.slice(0, 150)}`);
    console.log(`    customFields=${JSON.stringify(r.customFields)?.slice(0, 200)}`);
    console.log(`    ownerships=${JSON.stringify(r.ownerships)?.slice(0, 150)}`);
    console.log(`    adviserIds=${JSON.stringify(r.adviserIds)?.slice(0, 100)} creatorId=${r.creatorId}`);
  }
  await sleep(3000);

  // ۴) صفحهٔ عمومی وب‌سایت (HTML/JSON-LD/__NEXT_DATA__)
  const siteBase = dept === "kalanshahr" ? "https://kalanshahr.com" : "https://royalmelk.com";
  const paths = ["/listings/" + s.uuid, "/estate/" + s.uuid, "/properties/" + s.uuid];
  for (const p of paths) {
    const res = await fetch(siteBase + p, { headers: { Accept: "text/html" } }).catch(() => null);
    if (res && res.status === 200) {
      const html = await res.text();
      const hasJsonLd = html.includes("application/ld+json");
      const hasNext = html.includes("__NEXT_DATA__");
      console.log(`  ${res.status} ${siteBase}${p} → ${html.length}B jsonLd=${hasJsonLd} next=${hasNext}`);
      if (hasNext) {
        const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
        if (m) {
          const nd = JSON.parse(m[1]);
          const pageProps = nd.props?.pageProps ?? {};
          const estate = pageProps.estate ?? pageProps.data ?? pageProps;
          console.log(`    __NEXT_DATA__ estate keys: ${Object.keys(estate).slice(0, 30).join(",")}`);
          for (const k of ["address", "exactAddress", "owner", "owners", "ownership", "user", "creator", "adviser", "advisers", "phoneNumber", "mobile"]) {
            const v = (estate as any)[k];
            if (v !== undefined && v !== null) console.log(`    ${k}: ${JSON.stringify(v)?.slice(0, 150)}`);
          }
        }
      }
      break;
    } else {
      console.log(`  ${res?.status ?? "ERR"} ${siteBase}${p}`);
    }
    await sleep(1500);
  }
}
