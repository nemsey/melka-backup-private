#!/usr/bin/env bun
/**
 * probe-routes-gold.ts — DIR-MKT-GOLDEN100-20261226 · پروب ۴ (مسیرهای طلایی)
 * ---------------------------------------------------------------------------
 * کشف از ziggy-routes PN-047 (۱۵۵ مسیر):
 *   ۱) contacts/filings/{page?} — صفحه‌بندی مسیری (نه query!) — دفترچهٔ مالکان
 *   ۲) contacts/potentials/{page?} — دفترچهٔ متقاضیان (صفحه‌بندی مسیری)
 *   ۳) Melketunfilingplus/show/{id} — جزئیات هر فایل (numeric id!)
 *   ۴) MelketunPublicFilingPlus/{page?} — نمای عمومی filings (عمق + مالک؟)
 *   ۵) PublicPotentials/{page?} — نمای عمومی درخواست‌ها
 *   ۶) Potentials/getMyRelatedFilings/{potentialId}
 *   ۷) Melketunfilingplus/search/{keyWord}/{page?} — جستجو با صفحه‌بندی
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
  const dataRows = (props: Record<string, unknown> | null, key: string): Array<Record<string, unknown>> => {
    if (!props) return [];
    for (const k of [key, "contacts", "filings", "potentials", "filing", "potential", "data"]) {
      const b = props[k] as { data?: Array<Record<string, unknown>> } | undefined;
      if (b && Array.isArray(b.data) && b.data.length > 0) return b.data;
      if (Array.isArray(b) && (b as Array<Record<string, unknown>>).length > 0) return b as Array<Record<string, unknown>>;
    }
    return [];
  };
  const dump = (name: string, props: Record<string, unknown> | null) => {
    if (props) writeFileSync(`/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/${name}.json`, JSON.stringify(props, null, 1), "utf8");
  };

  // ═══ ۱) صفحه‌بندی مسیری contacts/filings ═══
  log("\n══ ۱) contacts/filings — صفحه‌بندی مسیری ══");
  for (const p of [2, 3, 5, 10, 30, 100]) {
    const r = await get(`/contacts/filings/${p}`);
    const rows = dataRows(r.props, "contacts");
    const uniq = new Set(rows.map((x) => JSON.stringify(x))).size;
    log(`  /contacts/filings/${p} → HTTP ${r.status} · ${rows.length} ردیف · یکتا ${uniq}${rows.length ? ` · نمونه: ${JSON.stringify(rows[0]).slice(0, 120)}` : ""}`);
    if (p === 2) dump("contacts-filings-path2", r.props);
    await sleep(3000);
  }

  // ═══ ۲) صفحه‌بندی مسیری contacts/potentials ═══
  log("\n══ ۲) contacts/potentials — صفحه‌بندی مسیری ══");
  for (const p of [2, 3, 5, 10, 30, 100]) {
    const r = await get(`/contacts/potentials/${p}`);
    const rows = dataRows(r.props, "contacts");
    const uniq = new Set(rows.map((x) => JSON.stringify(x))).size;
    log(`  /contacts/potentials/${p} → HTTP ${r.status} · ${rows.length} ردیف · یکتا ${uniq}${rows.length ? ` · نمونه: ${JSON.stringify(rows[0]).slice(0, 120)}` : ""}`);
    if (p === 2) dump("contacts-potentials-path2", r.props);
    await sleep(3000);
  }

  // ═══ ۳) Melketunfilingplus/show/{id} — جزئیات فایل ═══
  log("\n══ ۳) Melketunfilingplus/show/{id} — جزئیات ══");
  for (const id of ["4256", "444", "4243"]) {
    const r = await get(`/Melketunfilingplus/show/${id}`);
    const ok = r.status === 200 && r.props;
    const keys = ok ? Object.keys(r.props as Record<string, unknown>).filter((k) => !["errors", "name", "quote", "auth"].includes(k)) : [];
    log(`  show/${id} → HTTP ${r.status} · کلیدهای داده: ${keys.join(",") || "—"}`);
    if (ok && keys.length > 0) {
      dump(`filing-show-${id}`, r.props);
      for (const k of keys) {
        const v = (r.props as Record<string, unknown>)[k];
        const s = typeof v === "object" ? JSON.stringify(v) : String(v);
        if (s && s.length > 10 && s.length < 2500) log(`    ${k}: ${s.slice(0, 700)}`);
      }
    }
    await sleep(3000);
  }

  // ═══ ۴) MelketunPublicFilingPlus — نمای عمومی filings ═══
  log("\n══ ۴) MelketunPublicFilingPlus — عمق و ساختار ══");
  {
    const r = await get("/MelketunPublicFilingPlus");
    const rows = dataRows(r.props, "filings");
    log(`  page 1 → HTTP ${r.status} · ${rows.length} ردیف${rows.length ? ` · کلیدها: ${Object.keys(rows[0]).join(",")}` : ""}`);
    if (rows.length) { log(`  نمونه: ${JSON.stringify(rows[0]).slice(0, 450)}`); dump("public-filings-p1", r.props); }
    await sleep(3000);
    // عمق
    let last = 0;
    for (const p of [2, 5, 20, 60, 150, 200]) {
      const r2 = await get(`/MelketunPublicFilingPlus/${p}`);
      const rows2 = dataRows(r2.props, "filings");
      log(`  page ${p} → HTTP ${r2.status} · ${rows2.length} ردیف`);
      if (r2.status !== 200 || rows2.length === 0) break;
      last = p;
      await sleep(3000);
    }
    log(`  عمق مؤید: تا صفحهٔ ${last}`);
  }

  // ═══ ۵) PublicPotentials — نمای عمومی درخواست‌ها ═══
  log("\n══ ۵) PublicPotentials — عمق و ساختار ══");
  {
    const r = await get("/PublicPotentials");
    const rows = dataRows(r.props, "potentials");
    log(`  page 1 → HTTP ${r.status} · ${rows.length} ردیف${rows.length ? ` · کلیدها: ${Object.keys(rows[0]).join(",")}` : ""}`);
    if (rows.length) { log(`  نمونه: ${JSON.stringify(rows[0]).slice(0, 450)}`); dump("public-potentials-p1", r.props); }
    await sleep(3000);
    let last = 0;
    for (const p of [2, 5, 20, 60, 150, 300]) {
      const r2 = await get(`/PublicPotentials/${p}`);
      const rows2 = dataRows(r2.props, "potentials");
      log(`  page ${p} → HTTP ${r2.status} · ${rows2.length} ردیف`);
      if (r2.status !== 200 || rows2.length === 0) break;
      last = p;
      await sleep(3000);
    }
    log(`  عمق مؤید: تا صفحهٔ ${last}`);
  }

  // ═══ ۶) Potentials/getMyRelatedFilings ═══
  log("\n══ ۶) Potentials/getMyRelatedFilings/{id} ══");
  for (const pid of ["41", "42"]) {
    const r = await get(`/Potentials/getMyRelatedFilings/${pid}`);
    log(`  ${pid} → HTTP ${r.status} · len=${r.text.length}`);
    if (r.status === 200 && r.props) dump(`pot-related-filings-${pid}`, r.props);
    await sleep(3000);
  }

  // ═══ ۷) جستجوی filings با صفحه‌بندی ═══
  log("\n══ ۷) Melketunfilingplus/search/{q}/{page} ══");
  {
    const r = await get(`/Melketunfilingplus/search/${encodeURIComponent("آپارتمان")}/1`);
    const rows = dataRows(r.props, "filings");
    log(`  search آپارتمان/1 → HTTP ${r.status} · ${rows.length} ردیف${rows.length ? ` · کلیدها: ${Object.keys(rows[0]).join(",")}` : ""}`);
    if (rows.length) log(`  نمونه: ${JSON.stringify(rows[0]).slice(0, 400)}`);
    await sleep(3000);
  }

  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-routes-gold.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-routes-gold.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
