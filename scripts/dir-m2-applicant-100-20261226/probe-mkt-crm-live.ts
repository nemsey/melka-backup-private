#!/usr/bin/env bun
/**
 * probe-mkt-crm-live.ts — DIR-M2-APPLICANT-100-20261226 · پروب ۶
 * ---------------------------------------------------------------------------
 * نقشهٔ مسیر کامل CRM ملکتون (ziggy) این‌ها را نشان داد:
 *   · Potentials/show/{id} — نمای جزئیات هر درخواست (M2)
 *   · Potentials/search/{keyWord}/{page?} — جستجو
 *   · Potentials/getMyRelatedFilings/{potentialId}
 *   · contacts/all + contacts/getUserFromVtigerId/{id}
 *   · leads — ماژول سرنخ (سرچشمهٔ potentials از potential/create/{leadId})
 * این پروب همه را زنده (مستقیم → رلهٔ گوشی) می‌آزماید و ساختار props را
 * dump می‌کند تا مسیر طلایی تکمیل متقاضی M2 (نام+موبایل) پیدا شود.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

async function main() {
  const { readMktCrmSession, readMktCredentials, mktCrmLogin, MktCookieJar, extractInertiaProps } =
    await import("../../src/lib/integrations/melketun/mkt-connector");
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  const { writeFileSync, mkdirSync } = await import("node:fs");
  mkdirSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out", { recursive: true });

  // ۱) سشن زنده — از خزانه یا ورود تازه
  let jar: import("../../src/lib/integrations/melketun/mkt-connector").MktCookieJar | null = null;
  const sess = await readMktCrmSession(db).catch(() => null);
  if (sess) jar = MktCookieJar.fromRecord(sess.cookies);
  if (jar) {
    const check = await mktFetch("https://melketun.app/dashboard", { headers: { Cookie: jar.header() }, redirect: "manual", timeoutMs: 20000 });
    log(`سشن خزانه: GET /dashboard → HTTP ${check.status} (${check.via})`);
    if (check.status !== 200) jar = null;
  }
  if (!jar) {
    const creds = await readMktCredentials(db).catch(() => null);
    if (!creds) { log("نه سشن نه اعتبارنامه — auth_required صادقانه"); return; }
    const errs: string[] = [];
    jar = await mktCrmLogin(creds.username, creds.password, errs);
    log(`ورود تازه: ${jar ? "موفق" : `ناموفق — ${errs[0] ?? "?"}`}`);
    if (!jar) return;
  }

  const H = { Cookie: jar.header(), Accept: "text/html" };
  const fetchPage = async (path: string) => {
    const r = await mktFetch(`https://melketun.app${path}`, { headers: H, redirect: "manual", timeoutMs: 25000 });
    return r;
  };
  const dump = (label: string, html: string) => {
    const props = extractInertiaProps(html);
    writeFileSync(`/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/mkt-${label}.json`, JSON.stringify(props, null, 1), "utf8");
    return props;
  };

  // ۲) نمونه potentials — یکی با نام، یکی بدون
  const withName = await db.requestRecord.findFirst({ where: { source: "melketun", customerName: { not: null } }, orderBy: { createdAt: "desc" }, select: { requestCode: true, customerName: true } });
  const noName = await db.requestRecord.findFirst({ where: { source: "melketun", customerName: null }, orderBy: { createdAt: "desc" }, select: { requestCode: true } });
  for (const [label, row] of [["pot-show-named", withName], ["pot-show-unnamed", noName]] as const) {
    if (!row) continue;
    const vtigerId = row.requestCode.replace(/^MKT-/, "");
    log(`\n══ ${label}: ${row.requestCode} ══`);
    const r = await fetchPage(`/Potentials/show/${vtigerId}`);
    log(`GET /Potentials/show/${vtigerId} → HTTP ${r.status} (${r.via}) len=${r.text.length}`);
    if (r.status === 200) {
      const props = dump(label, r.text);
      const keys = props ? Object.keys(props) : [];
      log(`کلیدهای props: ${keys.join(", ")}`);
      for (const k of keys) {
        const s = JSON.stringify((props as Record<string, unknown>)[k]);
        if (s && s.length > 2) log(`  ${k}: ${s.slice(0, 400)}`);
      }
    }
    await new Promise((res) => setTimeout(res, 3000));
  }

  // ۳) leads
  log(`\n══ /leads ══`);
  const leadsRes = await fetchPage("/leads");
  log(`GET /leads → HTTP ${leadsRes.status} len=${leadsRes.text.length}`);
  if (leadsRes.status === 200) {
    const props = dump("leads", leadsRes.text);
    const keys = props ? Object.keys(props) : [];
    log(`کلیدها: ${keys.join(", ")}`);
    for (const k of keys) {
      const s = JSON.stringify((props as Record<string, unknown>)[k]);
      if (s && s.length > 2 && s.length < 900) log(`  ${k}: ${s.slice(0, 500)}`);
    }
  }
  await new Promise((res) => setTimeout(res, 3000));

  // ۴) contacts/all
  log(`\n══ /contacts/all ══`);
  const allRes = await fetchPage("/contacts/all");
  log(`GET /contacts/all → HTTP ${allRes.status} len=${allRes.text.length}`);
  if (allRes.status === 200) {
    const props = dump("contacts-all", allRes.text);
    const keys = props ? Object.keys(props) : [];
    log(`کلیدها: ${keys.join(", ")}`);
    const contacts = (props as Record<string, unknown> | null)?.contacts as { data?: Array<Record<string, unknown>> } | undefined;
    const rows = contacts?.data ?? [];
    log(`ردیف‌ها: ${rows.length}`);
    if (rows.length > 0) log(`نمونه ردیف: ${JSON.stringify(rows[0]).slice(0, 400)}`);
  }
  await new Promise((res) => setTimeout(res, 3000));

  // ۵) جستجوی potentials
  if (withName?.customerName) {
    const kw = withName.customerName.split(" ").slice(-1)[0]; // نام خانوادگی
    log(`\n══ /Potentials/search/${kw} ══`);
    const sr = await fetchPage(`/Potentials/search/${encodeURIComponent(kw)}`);
    log(`HTTP ${sr.status} len=${sr.text.length}`);
    if (sr.status === 200) {
      const props = dump("pot-search", sr.text);
      const potentials = (props as Record<string, unknown> | null)?.potentials as { data?: Array<Record<string, unknown>> } | undefined;
      const rows = potentials?.data ?? [];
      log(`نتایج: ${rows.length}`);
      if (rows[0]) log(`نمونه: ${JSON.stringify(rows[0]).slice(0, 500)}`);
    }
    await new Promise((res) => setTimeout(res, 3000));
  }

  // ۶) getMyRelatedFilings برای نمونه
  if (withName) {
    const vtigerId = withName.requestCode.replace(/^MKT-/, "");
    log(`\n══ /Potentials/getMyRelatedFilings/${vtigerId} ══`);
    const rr = await fetchPage(`/Potentials/getMyRelatedFilings/${vtigerId}`);
    log(`HTTP ${rr.status} len=${rr.text.length} · ${rr.text.slice(0, 240).replace(/\n/g, " ")}`);
  }

  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-mkt-crm-live.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-mkt-crm-live.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
