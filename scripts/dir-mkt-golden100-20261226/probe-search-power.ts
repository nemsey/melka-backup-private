#!/usr/bin/env bun
/**
 * probe-search-power.ts — DIR-MKT-GOLDEN100-20261226 · پروب ۵ (قدرت جستجوی طلایی)
 * ---------------------------------------------------------------------------
 * کشف: /Melketunfilingplus/search/{q}/{page} ردیف‌های کامل خصوصی برمی‌گرداند
 * (ownerName + phone + consultantName). این پروب می‌آزماید:
 *   ۱) آیا جستجو ردیف‌های تاریخی (فراتر از ۲۲ فعال) را می‌بیند؟
 *   ۲) عمق صفحه‌بندی جستجو
 *   ۳) فرم ویرایش فایل (filing/edit/{id}) — فیلدهای مالک؟
 *   ۴) جستجوی Potentials — پوشش متقاضی
 *   ۵) ماژول leads — سرنخ‌های تاریخی با نام/موبایل مشتری
 */
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const OUT: string[] = [];
const log = (s = "") => { console.log(s); OUT.push(s); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { readMktCrmSession, MktCookieJar, extractInertiaProps } =
    await import("../../src/lib/integrations/melketun/mkt-connector");
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  const { writeFileSync } = await import("node:fs");
  const sess = await readMktCrmSession(db).catch(() => null);
  if (!sess) { log("سشن نیست"); process.exit(2); }
  const jar = MktCookieJar.fromRecord(sess.cookies);
  const H = { Cookie: jar.header(), Accept: "text/html" };
  const get = async (path: string) => {
    const r = await mktFetch(`https://melketun.app${path}`, { headers: H, redirect: "manual", timeoutMs: 25000 });
    return { status: r.status, props: r.status === 200 ? extractInertiaProps(r.text) : null, text: r.text };
  };

  // ═══ ۱) جستجوی واژه‌های پرتکرار — چند ردیف؟ ═══
  log("\n══ ۱) جستجوی واژه‌های پرتکرار (شمارش کل) ══");
  const words = ["آپارتمان", "فروش", "رهن", "اجاره", "زمین", "مغازه", "تبریز", "ولیعصر", "a", "e"];
  const wordCount: Record<string, number> = {};
  for (const w of words) {
    const r = await get(`/Melketunfilingplus/search/${encodeURIComponent(w)}/1`);
    const rows = ((r.props?.filings as { data?: Array<Record<string, unknown>> } | undefined)?.data) ?? [];
    wordCount[w] = rows.length;
    log(`  «${w}»/1 → HTTP ${r.status} · ${rows.length} ردیف`);
    if (rows.length > 0) log(`    نمونه کد: ${rows.slice(0, 5).map((x) => x.code).join(",")}`);
    await sleep(3000);
  }

  // ═══ ۲) عمق صفحه‌بندی جستجو — آیا صفحهٔ ۲+ ردیف تازه دارد؟ ═══
  log("\n══ ۲) عمق صفحه‌بندی جستجو ══");
  const seen = new Set<string>();
  for (let page = 1; page <= 12; page++) {
    const r = await get(`/Melketunfilingplus/search/${encodeURIComponent("فروش")}/${page}`);
    const rows = ((r.props?.filings as { data?: Array<Record<string, unknown>> } | undefined)?.data) ?? [];
    let fresh = 0;
    for (const x of rows) { const c = String(x.code ?? ""); if (c && !seen.has(c)) { seen.add(c); fresh++; } }
    log(`  فروش/${page} → HTTP ${r.status} · ${rows.length} ردیف · تازه ${fresh} · تجمعی ${seen.size}`);
    if (rows.length === 0) break;
    await sleep(3000);
  }
  log(`  کدهای یکتای تجمعی از «فروش»: ${seen.size}`);

  // ═══ ۳) فرم ویرایش فایل ═══
  log("\n══ ۳) filing/edit/{id} — فرم ویرایش ══");
  for (const id of ["444", "4256", "4243"]) {
    const r = await get(`/filing/edit/${id}`);
    const ok = r.status === 200 && r.props;
    const keys = ok ? Object.keys(r.props as Record<string, unknown>).filter((k) => !["errors", "name", "quote", "auth"].includes(k)) : [];
    log(`  edit/${id} → HTTP ${r.status} · کلیدها: ${keys.join(",") || "—"}`);
    if (ok) {
      for (const k of keys) {
        const v = (r.props as Record<string, unknown>)[k];
        const s = typeof v === "object" ? JSON.stringify(v) : String(v);
        if (s && s.length > 10 && s.length < 1800 && /owner|phone|mobile|name|filer|customer|موبایل|مالک/i.test(k + s.slice(0, 400))) {
          log(`    ${k}: ${s.slice(0, 800)}`);
        }
      }
      const { writeFileSync: wf } = await import("node:fs");
      wf(`/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/filing-edit-${id}.json`, JSON.stringify(r.props, null, 1), "utf8");
    }
    await sleep(3000);
  }

  // ═══ ۴) جستجوی Potentials ═══
  log("\n══ ۴) Potentials/search/{q} ══");
  for (const q of ["خرید", "اجاره", "آپارتمان"]) {
    const r = await get(`/Potentials/search/${encodeURIComponent(q)}/1`);
    const rows = ((r.props?.potentials as { data?: Array<Record<string, unknown>> } | undefined)?.data) ?? [];
    const named = rows.filter((x) => String(x.contactName ?? "").trim() !== "").length;
    log(`  «${q}»/1 → HTTP ${r.status} · ${rows.length} ردیف · نام‌دار ${named}`);
    await sleep(3000);
  }

  // ═══ ۵) ماژول leads ═══
  log("\n══ ۵) ماژول leads ══");
  for (const [label, path] of [
    ["leads", "/leads"],
    ["leads/assigned", "/leads/assigned"],
  ] as const) {
    const r = await get(path);
    const ok = r.status === 200 && r.props;
    const keys = ok ? Object.keys(r.props as Record<string, unknown>).filter((k) => !["errors", "name", "quote", "auth"].includes(k)) : [];
    log(`  ${label} → HTTP ${r.status} · کلیدها: ${keys.join(",") || "—"}`);
    if (ok) {
      for (const k of keys) {
        const v = (r.props as Record<string, unknown>)[k];
        const s = typeof v === "object" ? JSON.stringify(v) : String(v);
        if (s && s.length > 10 && s.length < 2000) log(`    ${k}: ${s.slice(0, 600)}`);
      }
    }
    await sleep(3000);
  }

  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-search-power.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-search-power.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
