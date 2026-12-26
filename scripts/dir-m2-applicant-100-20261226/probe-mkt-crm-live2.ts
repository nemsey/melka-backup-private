#!/usr/bin/env bun
/**
 * probe-mkt-crm-live2.ts — DIR-M2-APPLICANT-100-20261226 · پروب ۷
 * ---------------------------------------------------------------------------
 * دنبالهٔ کشف طلایی MKT:
 *   ۱) آیا نمای فهرست /Potentials/{n} خودش mobile دارد؟ (شکل کامل ردیف فهرست)
 *   ۲) /Potentials/show/{full_id} با شناسهٔ عددی (۴۱ نه POT4387)
 *   ۳) صفحه‌بندی contacts/all + شمار کل + جستجوی contacts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

async function main() {
  const { readMktCrmSession, MktCookieJar, extractInertiaProps } =
    await import("../../src/lib/integrations/melketun/mkt-connector");
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  const { writeFileSync } = await import("node:fs");

  const sess = await readMktCrmSession(db).catch(() => null);
  if (!sess) { log("سشن نیست"); return; }
  const jar = MktCookieJar.fromRecord(sess.cookies);
  const H = { Cookie: jar.header(), Accept: "text/html" };

  const fetchPage = async (path: string) => {
    const r = await mktFetch(`https://melketun.app${path}`, { headers: H, redirect: "manual", timeoutMs: 25000 });
    return r;
  };

  // ۱) نمای فهرست — شکل کامل ردیف
  log("══ ۱) /Potentials/1 — شکل ردیف فهرست ══");
  const listRes = await fetchPage("/Potentials/1");
  log(`HTTP ${listRes.status} (${listRes.via}) len=${listRes.text.length}`);
  if (listRes.status === 200) {
    const props = extractInertiaProps(listRes.text);
    if (props) {
      writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/mkt-pot-list1.json", JSON.stringify(props, null, 1), "utf8");
      const potentials = (props as Record<string, unknown>).potentials as { data?: Array<Record<string, unknown>>; meta?: Record<string, unknown> } | undefined;
      const rows = potentials?.data ?? [];
      log(`ردیف‌ها: ${rows.length} · meta: ${JSON.stringify(potentials?.meta ?? {}).slice(0, 200)}`);
      if (rows[0]) {
        log(`کلیدهای ردیف فهرست: ${Object.keys(rows[0]).join(", ")}`);
        log(`نمونه کامل: ${JSON.stringify(rows[0], null, 1).slice(0, 700)}`);
      }
    }
  }
  await new Promise((r) => setTimeout(r, 3000));

  // ۲) show با شناسهٔ عددی
  log("\n══ ۲) /Potentials/show/41 ══");
  const showRes = await fetchPage("/Potentials/show/41");
  log(`HTTP ${showRes.status} len=${showRes.text.length}`);
  if (showRes.status === 200) {
    const props = extractInertiaProps(showRes.text);
    writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/mkt-pot-show-41.json", JSON.stringify(props, null, 1), "utf8");
    if (props) {
      for (const [k, v] of Object.entries(props as Record<string, unknown>)) {
        const s = JSON.stringify(v);
        if (s && s.length > 2 && s.length < 1200) log(`  ${k}: ${s.slice(0, 700)}`);
      }
    }
  }
  await new Promise((r) => setTimeout(r, 3000));

  // ۳) contacts/all صفحه ۲ + شمار کل
  log("\n══ ۳) /contacts/all?page=2 ══");
  const c2 = await fetchPage("/contacts/all?page=2");
  log(`HTTP ${c2.status}`);
  if (c2.status === 200) {
    const props = extractInertiaProps(c2.text);
    if (props) {
      const contacts = (props as Record<string, unknown>).contacts as { data?: Array<Record<string, unknown>>; meta?: Record<string, unknown> } | undefined;
      log(`meta: ${JSON.stringify(contacts?.meta ?? {}).slice(0, 260)}`);
      log(`ردیف‌ها: ${contacts?.data?.length ?? 0} · نمونه: ${JSON.stringify(contacts?.data?.[0] ?? {}).slice(0, 160)}`);
    }
  }
  await new Promise((r) => setTimeout(r, 3000));

  // ۴) جستجوی contacts با نام نمونه
  log("\n══ ۴) /contacts/potentials?search=محمدی ══");
  const cs = await fetchPage(`/contacts/potentials?search=${encodeURIComponent("محمدی")}`);
  log(`HTTP ${cs.status}`);
  if (cs.status === 200) {
    const props = extractInertiaProps(cs.text);
    if (props) {
      writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/mkt-contacts-search.json", JSON.stringify(props, null, 1), "utf8");
      const contacts = (props as Record<string, unknown>).contacts as { data?: Array<Record<string, unknown>> } | undefined;
      const rows = contacts?.data ?? [];
      log(`نتایج: ${rows.length}`);
      for (const r of rows.slice(0, 5)) log(`  ${JSON.stringify(r).slice(0, 200)}`);
    }
  }

  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-mkt-crm-live2.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-mkt-crm-live2.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
