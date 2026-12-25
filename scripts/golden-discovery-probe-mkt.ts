/**
 * golden-discovery-probe-mkt.ts — MKT: پروب عمیق CRM برای مالک M1 و متقاضی M2
 *   · ورود با اعتبارنامهٔ خزانه (سشن پایدار)
 *   · ساختار ردیف filings (نمای خصوصی مالک؟)
 *   · /contacts/filings و /contacts/potentials — رجیستری تماس‌ها
 *   · صفحات جزئیات فایل/درخواست — شمارهٔ تماس مالک/متقاضی
 */
const mktConnector = await import("../src/lib/integrations/melketun/mkt-connector");
const { readMktCredentials, readMktCrmSession, mktCrmLogin, mktFetchModule, extractInertiaProps, mktFetch } = mktConnector;
const { MktCookieJar } = (mktConnector as unknown as { MktCookieJar: new () => { header(): string; absorbLines(lines: string[]): void } });

const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

// ۱) اعتبارنامه + سشن
const creds = await readMktCredentials(null);
if (!creds) { log("اعتبارنامهٔ MKT غایب"); process.exit(1); }
const errors: string[] = [];
let jar = new MktCookieJar();
const savedSession = await readMktCrmSession(null);
if (savedSession) {
  // بازسازی jar از کوکی‌های ذخیره‌شده — MktCookieJar absorb از خطوط؟ ساختار را ببینیم
  log(`سشن ذخیره‌شده موجود (کوکی‌ها: ${Object.keys(savedSession.cookies).join(",")})`);
}
// ورود تازه (مطمئن‌ترین مسیر)
const fresh = await mktCrmLogin(creds.username, creds.password, errors);
if (!fresh) {
  log(`ورود ناموفق: ${errors.join(" | ")}`);
  process.exit(1);
}
jar = fresh;
log(`ورود CRM موفق — کوکی‌ها: ${jar.header().slice(0, 80)}…`);

const base = "https://melketun.app";

// ۲) ردیف filings صفحهٔ ۱ — تمام کلیدها
const mod1 = await mktFetchModule(jar, (n) => `/Melketunfilingplus/${n}`, "filings", errors, base);
log(`\nfilings: rows=${mod1.rows.length} badPages=${JSON.stringify(mod1.badPages)}`);
if (mod1.rows.length > 0) {
  const allKeys = new Set<string>();
  for (const r of mod1.rows.slice(0, 30)) Object.keys(r).forEach((k) => allKeys.add(k));
  log(`کلیدهای filings: ${[...allKeys].join(", ")}`);
  log(`ردیف اول: ${JSON.stringify(mod1.rows[0]).slice(0, 900)}`);
  // شمار ردیف‌های دارای مالک
  let withOwner = 0;
  for (const r of mod1.rows) if ((r as Record<string, unknown>).privateOwnerName) withOwner++;
  log(`filings با privateOwnerName در صفحهٔ نخست: ${withOwner}/${mod1.rows.length}`);
}

// ۳) contacts/filings — رجیستری تماس فایل‌ها
const mod2 = await mktFetchModule(jar, (n) => `/contacts/filings${n > 1 ? `?page=${n}` : ""}`, "filings", errors, base);
log(`\ncontacts/filings: rows=${mod2.rows.length}`);
if (mod2.rows.length > 0) {
  log(`کلیدها: ${Object.keys(mod2.rows[0]).join(", ")}`);
  log(`ردیف اول: ${JSON.stringify(mod2.rows[0]).slice(0, 700)}`);
}

// ۴) contacts/potentials — رجیستری تماس درخواست‌ها
const mod3 = await mktFetchModule(jar, (n) => `/contacts/potentials${n > 1 ? `?page=${n}` : ""}`, "potentials", errors, base);
log(`\ncontacts/potentials: rows=${mod3.rows.length}`);
if (mod3.rows.length > 0) {
  log(`کلیدها: ${Object.keys(mod3.rows[0]).join(", ")}`);
  log(`ردیف اول: ${JSON.stringify(mod3.rows[0]).slice(0, 700)}`);
}

// ۵) صفحهٔ جزئیات فایل — آیا نمای جزئیات مالک دارد؟
const sampleFiling = mod1.rows[0] as Record<string, unknown> | undefined;
const filingId = sampleFiling?.id ? String(sampleFiling.id) : (sampleFiling?.full_id ? String(sampleFiling.full_id) : null);
if (filingId) {
  for (const path of [`/Melketunfilingplus/detail/${filingId}`, `/filings/${filingId}`, `/Melketunfilingplus/${filingId}`]) {
    try {
      const r = await mktFetch(`${base}${path}`, { headers: { Cookie: jar.header(), Accept: "text/html" }, redirect: "manual", timeoutMs: 20000 });
      log(`\nجزئیات ${path}: HTTP ${r.status}`);
      if (r.status === 200) {
        const props = extractInertiaProps(r.text);
        if (props) {
          log(`  props کلیدها: ${Object.keys(props).join(", ")}`);
          log(`  props (کوتاه): ${JSON.stringify(props).slice(0, 800)}`);
        } else log(`  (Inertia props یافت نشد — len=${r.text.length})`);
        break;
      }
    } catch (e) { log(`  ${path}: ERR ${String(e).slice(0, 60)}`); }
  }
}

// ۶) صفحهٔ جزئیات potential
const mod4 = await mktFetchModule(jar, (n) => `/Potentials/${n}`, "potentials", errors, base);
log(`\nPotentials: rows=${mod4.rows.length}`);
if (mod4.rows.length > 0) {
  log(`کلیدها: ${Object.keys(mod4.rows[0]).join(", ")}`);
  const p0 = mod4.rows[0] as Record<string, unknown>;
  log(`ردیف اول: ${JSON.stringify(p0).slice(0, 700)}`);
  const potId = p0.id ? String(p0.id) : null;
  if (potId) {
    for (const path of [`/Potentials/detail/${potId}`, `/potentials/${potId}`]) {
      const r = await mktFetch(`${base}${path}`, { headers: { Cookie: jar.header(), Accept: "text/html" }, redirect: "manual", timeoutMs: 20000 });
      log(`جزئیات potential ${path}: HTTP ${r.status}`);
      if (r.status === 200) {
        const props = extractInertiaProps(r.text);
        if (props) log(`  props: ${JSON.stringify(props).slice(0, 800)}`);
        break;
      }
    }
  }
}

const { writeFileSync, mkdirSync } = await import("node:fs");
mkdirSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226", { recursive: true });
writeFileSync("/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226/probe-mkt.log", OUT.join("\n"), "utf8");
log(`\nشاهد: probe-mkt.log`);
