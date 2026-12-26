#!/usr/bin/env bun
/**
 * probe-mkt-leads-contacts.ts — DIR-M2-APPLICANT-100-20261226 · پروب ۹
 * ---------------------------------------------------------------------------
 * ۱) /leads → 302 کجا می‌رود؟ (ماژول سرنخ = سرچشمهٔ مشتریان قبل از potentials)
 * ۲) /contacts/getUserFromVtigerId/{id} و /contacts/getUserNumber/{id}
 * ۳) /contacts/all?search= (جستجوی دفترچهٔ کامل)
 * ۴) جستجوی نام‌های غیر-سرمستی در /contacts/potentials?search=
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
  const fetchPage = async (path: string, follow = false) => {
    const r = await mktFetch(`https://melketun.app${path}`, { headers: H, redirect: follow ? ("follow" as const) : ("manual" as const), timeoutMs: 25000 });
    return r;
  };

  // ۱) /leads با پیروی از redirect
  log("══ ۱) /leads (پیروی) ══");
  const leads = await fetchPage("/leads", true);
  log(`HTTP ${leads.status} · len=${leads.text.length} · path نهایی نامشخص (via ${leads.via})`);
  if (leads.status === 200) {
    const props = extractInertiaProps(leads.text);
    if (props) {
      writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/mkt-leads.json", JSON.stringify(props, null, 1), "utf8");
      const keys = Object.keys(props as Record<string, unknown>);
      log(`props: ${keys.join(", ")}`);
      for (const k of keys) {
        const v = (props as Record<string, unknown>)[k] as { data?: Array<Record<string, unknown>> } | undefined;
        if (v && Array.isArray(v.data) && v.data.length > 0) {
          log(`${k}: ${v.data.length} ردیف · کلیدها: ${Object.keys(v.data[0]).join(", ")}`);
          log(`  نمونه: ${JSON.stringify(v.data[0]).slice(0, 400)}`);
        }
      }
    }
  }
  await new Promise((r) => setTimeout(r, 3000));

  // ۲) resolver های contacts
  log("\n══ ۲) contacts resolvers ══");
  for (const [label, path] of [
    ["getUserFromVtigerId/617", "/contacts/getUserFromVtigerId/617"],
    ["getUserNumber/41", "/contacts/getUserNumber/41"],
  ] as const) {
    const r = await fetchPage(path);
    log(`${label} → HTTP ${r.status} · ${r.text.slice(0, 220).replace(/\n/g, " ")}`);
    await new Promise((res) => setTimeout(res, 3000));
  }

  // ۳) contacts/all با search
  log("\n══ ۳) /contacts/all?search=محمدی ══");
  const cs = await fetchPage(`/contacts/all?search=${encodeURIComponent("محمدی")}`);
  log(`HTTP ${cs.status}`);
  if (cs.status === 200) {
    const props = extractInertiaProps(cs.text);
    if (props) {
      const contacts = (props as Record<string, unknown>).contacts as { data?: Array<Record<string, unknown>> } | undefined;
      const rows = contacts?.data ?? [];
      log(`نتایج: ${rows.length}`);
      for (const r of rows.slice(0, 5)) log(`  ${JSON.stringify(r).slice(0, 200)}`);
    }
  }
  await new Promise((r) => setTimeout(r, 3000));

  // ۴) نام‌های غیر-سرمستی در دفترچهٔ potentials
  log("\n══ ۴) /contacts/potentials?search= نام‌های تاریخی ══");
  for (const name of ["سیفی", "سئوید", "جودی", "امام پور", "نجفی"]) {
    const r = await fetchPage(`/contacts/potentials?search=${encodeURIComponent(name)}`);
    if (r.status === 200) {
      const props = extractInertiaProps(r.text);
      const contacts = (props as Record<string, unknown> | null)?.contacts as { data?: Array<Record<string, unknown>> } | undefined;
      const rows = contacts?.data ?? [];
      log(`search=${name} → ${rows.length} نتیجه${rows.length ? ` · ${JSON.stringify(rows[0]).slice(0, 160)}` : ""}`);
    } else {
      log(`search=${name} → HTTP ${r.status}`);
    }
    await new Promise((res) => setTimeout(res, 3000));
  }

  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-mkt-leads-contacts.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-mkt-leads-contacts.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
