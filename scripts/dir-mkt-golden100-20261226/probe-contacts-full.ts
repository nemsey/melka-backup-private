#!/usr/bin/env bun
/**
 * probe-contacts-full.ts — DIR-MKT-GOLDEN100-20261226 · پروب ۲
 * ---------------------------------------------------------------------------
 * کشف طلایی: دفترچه‌های /contacts/filings (مالکان فایل‌ها) و
 * /contacts/potentials (متقاضیان) صفحه‌بندی عمیق دارند و در هر صفحه ۱۰ جفت
 * {ownerName, phone} می‌دهند. این پروب تا آخرین صفحه می‌رود و کتاب کامل را
 * ذخیره می‌کند (قانون ۱۳: ۳ث بین صفحات).
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MAX_PAGES = 400; // سقف ایمن — در صورت بیشتر بودن ادامه می‌دهیم در اجرای بعدی

async function main() {
  const { readMktCrmSession, MktCookieJar, extractInertiaProps } =
    await import("../../src/lib/integrations/melketun/mkt-connector");
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  const { writeFileSync } = await import("node:fs");

  const sess = await readMktCrmSession(db).catch(() => null);
  if (!sess) { log("سشن خزانه نیست"); process.exit(2); }
  const jar = MktCookieJar.fromRecord(sess.cookies);
  const H = { Cookie: jar.header(), Accept: "text/html" };

  const paginate = async (basePath: string, outName: string): Promise<Array<{ ownerName: string; phone: string }>> => {
    const all: Array<{ ownerName: string; phone: string }> = [];
    const seen = new Set<string>();
    for (let page = 1; page <= MAX_PAGES; page++) {
      const r = await mktFetch(`https://melketun.app${basePath}?page=${page}`, { headers: H, redirect: "manual", timeoutMs: 25000 });
      if (r.status !== 200) { log(`  ${basePath} page ${page} → HTTP ${r.status} — توقف`); break; }
      const props = extractInertiaProps(r.text);
      const bucket = props ? (props.contacts as { data?: Array<Record<string, unknown>> } | undefined) : undefined;
      const rows = bucket?.data ?? [];
      if (rows.length === 0) { log(`  ${basePath} page ${page} → خالی (پایان در صفحهٔ ${page - 1})`); break; }
      let newOnes = 0;
      for (const raw of rows) {
        const ownerName = String(raw.ownerName ?? "").trim();
        const phone = String(raw.phone ?? "").replace(/\D/g, "");
        if (!ownerName && !phone) continue;
        const key = `${ownerName}||${phone}`;
        if (seen.has(key)) continue;
        seen.add(key);
        all.push({ ownerName, phone });
        newOnes++;
      }
      if (page % 10 === 0 || newOnes === 0) log(`  ${basePath} page ${page} → ${rows.length} ردیف (تازه ${newOnes}) · تجمعی ${all.length}`);
      await sleep(3000);
    }
    writeFileSync(`/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/${outName}`, JSON.stringify(all, null, 1), "utf8");
    log(`  ${basePath} نهایی: ${all.length} جفت یکتا`);
    return all;
  };

  log("══ دفترچهٔ کامل مالکان فایل‌ها (/contacts/filings) ══");
  const filingsBook = await paginate("/contacts/filings", "contacts-filings-ALL.json");
  log(`══ مجموع: ${filingsBook.length} مالک با موبایل ══`);

  log("\n══ دفترچهٔ کامل متقاضیان (/contacts/potentials) ══");
  const potBook = await paginate("/contacts/potentials", "contacts-potentials-ALL.json");
  log(`══ مجموع: ${potBook.length} متقاضی با موبایل ══`);

  // آمار یکتایی موبایل‌ها (چند-نامی بودن؟)
  const mobSetF = new Set(filingsBook.map((x) => x.phone).filter(Boolean));
  const mobSetP = new Set(potBook.map((x) => x.phone).filter(Boolean));
  log(`موبایل یکتا: filings=${mobSetF.size} · potentials=${mobSetP.size} · اشتراک=${[...mobSetF].filter((x) => mobSetP.has(x)).length}`);

  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-contacts-full.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}

main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-contacts-full.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
