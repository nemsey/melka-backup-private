#!/usr/bin/env bun
/**
 * probe-mkt-search-coverage.ts — DIR-M2-APPLICANT-100-20261226 · پروب ۸
 * ---------------------------------------------------------------------------
 * پرسش طلایی: آیا /Potentials/search/{keyWord} همهٔ درخواست‌ها را می‌بیند
 * (نه فقط assignedUser=41)? واژه‌های عمومی عنوان (خرید/اجاره/رهن) باید
 * صدها ردیف بینند. + مقایسهٔ شکل ردیف PublicPotentials.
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

  // ۱) جستجوی عمومی «خرید» — صفحه ۱ و ۲
  for (const [kw, page] of [["خرید", 1], ["خرید", 2], ["اجاره", 1], ["رهن", 1]] as const) {
    log(`\n══ /Potentials/search/${kw}/${page} ══`);
    const r = await fetchPage(`/Potentials/search/${encodeURIComponent(kw)}/${page}`);
    log(`HTTP ${r.status} len=${r.text.length}`);
    if (r.status === 200) {
      const props = extractInertiaProps(r.text);
      if (props) {
        const potentials = (props as Record<string, unknown>).potentials as { data?: Array<Record<string, unknown>> } | undefined;
        const rows = potentials?.data ?? [];
        log(`ردیف‌ها: ${rows.length}`);
        for (const row of rows.slice(0, 4)) {
          log(`  ${row.code} contact=${String(row.contactName ?? "—").slice(0, 22)} mobile=${row.mobile ?? "—"} assigned=${row.assignedUser} consultant=${String(row.consultantName ?? "—").slice(0, 18)}`);
        }
        if (page === 1 && kw === "خرید") {
          writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/mkt-search-kharid-p1.json", JSON.stringify(props, null, 1), "utf8");
        }
      }
    }
    await new Promise((res) => setTimeout(res, 3000));
  }

  // ۲) PublicPotentials — شکل ردیف
  log(`\n══ /PublicPotentials/1 ══`);
  const pub = await fetchPage("/PublicPotentials/1");
  log(`HTTP ${pub.status} len=${pub.text.length}`);
  if (pub.status === 200) {
    const props = extractInertiaProps(pub.text);
    if (props) {
      writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/mkt-public-potentials-1.json", JSON.stringify(props, null, 1), "utf8");
      const keys = Object.keys(props as Record<string, unknown>);
      log(`props: ${keys.join(", ")}`);
      for (const k of keys) {
        const v = (props as Record<string, unknown>)[k] as { data?: Array<Record<string, unknown>> } | undefined;
        if (v && Array.isArray(v.data) && v.data.length > 0) {
          log(`${k}: ${v.data.length} ردیف · کلیدها: ${Object.keys(v.data[0]).join(", ")}`);
          log(`  نمونه: ${JSON.stringify(v.data[0]).slice(0, 420)}`);
        }
      }
    }
  }

  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-mkt-search-coverage.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-mkt-search-coverage.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
