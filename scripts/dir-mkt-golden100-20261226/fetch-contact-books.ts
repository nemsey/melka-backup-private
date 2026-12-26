#!/usr/bin/env bun
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const OUT: string[] = [];
const log = (s = "") => { console.log(s); OUT.push(s); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const { readMktCrmSession, MktCookieJar, extractInertiaProps } = await import("../../src/lib/integrations/melketun/mkt-connector");
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  const { writeFileSync } = await import("node:fs");
  const sess = await readMktCrmSession(db).catch(() => null);
  if (!sess) { log("سشن نیست"); process.exit(2); }
  const jar = MktCookieJar.fromRecord(sess.cookies);
  const H = { Cookie: jar.header(), Accept: "text/html" };
  const fetchBook = async (base: string): Promise<Array<{ ownerName: string; phone: string }>> => {
    const all: Array<{ ownerName: string; phone: string }> = [];
    const seen = new Set<string>();
    for (let p = 1; p <= 15; p++) {
      const r = await mktFetch(`https://melketun.app${base}${p > 1 ? `/${p}` : ""}`, { headers: H, redirect: "manual", timeoutMs: 25000 });
      if (r.status !== 200) break;
      const props = extractInertiaProps(r.text);
      const rows = ((props?.contacts as { data?: Array<Record<string, unknown>> } | undefined)?.data) ?? [];
      if (rows.length === 0) break;
      let fresh = 0;
      for (const raw of rows) {
        const ownerName = String(raw.ownerName ?? "").trim();
        const phone = String(raw.phone ?? "").replace(/\D/g, "");
        const key = ownerName + "||" + phone;
        if (!ownerName && !phone) continue;
        if (seen.has(key)) continue;
        seen.add(key);
        all.push({ ownerName, phone });
        fresh++;
      }
      if (fresh === 0 && p > 1) break;
      await sleep(3000);
    }
    return all;
  };
  log("══ filings book (مالکان فایل‌ها) ══");
  const filings = await fetchBook("/contacts/filings");
  log(`مجموع: ${filings.length}`);
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/contacts-filings-BOOK.json", JSON.stringify(filings, null, 1), "utf8");
  log("══ potentials book (متقاضیان) ══");
  const pots = await fetchBook("/contacts/potentials");
  log(`مجموع: ${pots.length}`);
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/contacts-potentials-BOOK.json", JSON.stringify(pots, null, 1), "utf8");
  log("══ all book (همهٔ تماس‌ها) ══");
  const alls = await fetchBook("/contacts/all");
  log(`مجموع: ${alls.length}`);
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/contacts-all-BOOK.json", JSON.stringify(alls, null, 1), "utf8");
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/fetch-contact-books.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => { log(`خطا: ${e}`); const { writeFileSync } = await import("node:fs"); writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/fetch-contact-books.log", OUT.join("\n"), "utf8"); await db.$disconnect(); process.exit(1); });
