#!/usr/bin/env bun
/**
 * probe-filings-depth.ts — DIR-MKT-GOLDEN100-20261226 · پروب ۳
 * عمق نمای filings و myFilings + پوشش مالک در ردیف‌ها.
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
    return { status: r.status, props: r.status === 200 ? extractInertiaProps(r.text) : null, text: r.text, via: r.via };
  };

  // ── عمق /Melketunfilingplus ──
  log("══ عمق نمای filings ══");
  let total = 0, withOwner = 0, withPhone = 0, pages = 0;
  const sampleByKey = new Map<string, unknown>();
  for (let page = 1; page <= 60; page++) {
    const r = await get(`/Melketunfilingplus${page > 1 ? `/${page}` : ""}`);
    if (r.status !== 200) { log(`  page ${page} → HTTP ${r.status}`); break; }
    const rows = ((r.props?.filings as { data?: Array<Record<string, unknown>> } | undefined)?.data) ?? [];
    if (rows.length === 0) { log(`  page ${page} → خالی — پایان در صفحهٔ ${page - 1}`); break; }
    pages++;
    total += rows.length;
    withOwner += rows.filter((x) => String(x.ownerName ?? "").trim() !== "").length;
    withPhone += rows.filter((x) => String(x.phone ?? "").trim() !== "").length;
    if (page === 1) { log(`  ردیف نمونه: ${JSON.stringify(rows[0]).slice(0, 550)}`); log(`  کلیدها: ${Object.keys(rows[0]).join(",")}`); }
    if (page % 5 === 0) log(`  page ${page} → ${rows.length} ردیف · تجمعی=${total} (مالک‌نام=${withOwner} · تلفن=${withPhone})`);
    await sleep(3000);
  }
  log(`  نتیجه: ${pages} صفحه · ${total} ردیف · نام مالک=${withOwner} · تلفن=${withPhone}`);

  // ── عمق /myFilings ──
  log("\n══ عمق /myFilings ══");
  let myTotal = 0, myOwnerName = 0, myOwnerPhone = 0, myPages = 0;
  for (let page = 1; page <= 40; page++) {
    const r = await get(`/myFilings${page > 1 ? `?page=${page}` : ""}`);
    if (r.status !== 200) { log(`  page ${page} → HTTP ${r.status}`); break; }
    const rows = ((r.props?.myFilings as { data?: Array<Record<string, unknown>> } | undefined)?.data) ?? [];
    if (rows.length === 0) { log(`  page ${page} → خالی — پایان در صفحهٔ ${page - 1}`); break; }
    myPages++; myTotal += rows.length;
    myOwnerName += rows.filter((x) => String(x.owner_name ?? "").trim() !== "").length;
    myOwnerPhone += rows.filter((x) => String(x.owner_phone ?? "").trim() !== "").length;
    if (page === 1) { log(`  کلیدها: ${Object.keys(rows[0]).join(",")}`); log(`  نمونه: ${JSON.stringify(rows[0]).slice(0, 400)}`); }
    if (rows.every((x, i, a) => JSON.stringify(x) === JSON.stringify(a[0]))) { log(`  page ${page} → همهٔ ردیف‌ها همان صفحهٔ ۱ (پارامتر نادیده) — توقف`); break; }
    await sleep(3000);
  }
  log(`  نتیجه myFilings: ${myPages} صفحه · ${myTotal} ردیف · owner_name=${myOwnerName} · owner_phone=${myOwnerPhone}`);

  // ── عمق /Potentials ──
  log("\n══ عمق /Potentials (امروز) ══");
  let potTotal = 0, potNamed = 0, potMobile = 0, potPages = 0;
  for (let page = 1; page <= 60; page++) {
    const r = await get(`/Potentials${page > 1 ? `/${page}` : ""}`);
    if (r.status !== 200) { log(`  page ${page} → HTTP ${r.status}`); break; }
    const rows = ((r.props?.potentials as { data?: Array<Record<string, unknown>> } | undefined)?.data) ?? [];
    if (rows.length === 0) { log(`  page ${page} → خالی — پایان در صفحهٔ ${page - 1}`); break; }
    potPages++; potTotal += rows.length;
    potNamed += rows.filter((x) => String(x.contactName ?? "").trim() !== "").length;
    potMobile += rows.filter((x) => String(x.mobile ?? "").trim() !== "").length;
    if (page % 5 === 0) log(`  page ${page} → تجمعی=${potTotal} (نام=${potNamed} · موبایل=${potMobile})`);
    await sleep(3000);
  }
  log(`  نتیجه Potentials: ${potPages} صفحه · ${potTotal} ردیف · نام=${potNamed} · موبایل=${potMobile}`);

  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-filings-depth.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-filings-depth.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
