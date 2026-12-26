#!/usr/bin/env bun
/**
 * probe-mkt-deep-recon.ts — DIR-MKT-GOLDEN100-20261226 · پروب ۱ (شناخت فراژرف)
 * ---------------------------------------------------------------------------
 * هدف مالک: «استخراج صددرصدی ستون مالک M1 و متقاضی M2 دپارتمان MKT بدون
 * هیچ پیش‌شرطی — با کشفیات طلایی و راهکارهای نوین».
 *
 * این پروب سطح نشانی‌های CRM ملکتون را که تاکنون دیده نشده‌اند یا کم‌کاوش
 * شده‌اند به‌صورت نظام‌مند می‌آزماید (قانون ۱۳: ۳ث بین اندپوینت‌ها):
 *   ۱) دفترچهٔ تماس‌ها (contacts) — تمام صفحات + ساختار ردیف‌ها + search
 *   ۲) نمای filings — ساختار ردیف زندهٔ امروز + تعداد صفحات (meta.last_page)
 *   ۳) نمای myFilings — ساختار ردیف (غنی‌سازی مالک)
 *   ۴) جزئیات filings — مسیرهای محتمل show/detail/edit
 *   ۵) جستجوی filings — /Melketunfilingplus/search/{q}
 *   ۶) اندپوینت‌های تماسِ فایل‌ها (مالکان واقعی) با صفحه‌بندی کامل
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { readMktCrmSession, MktCookieJar, extractInertiaProps } =
    await import("../../src/lib/integrations/melketun/mkt-connector");
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  const { writeFileSync } = await import("node:fs");

  const sess = await readMktCrmSession(db).catch(() => null);
  if (!sess) { log("سشن خزانه نیست — اتصال حساب مالک لازم است"); return; }
  const jar = MktCookieJar.fromRecord(sess.cookies);
  const H = { Cookie: jar.header(), Accept: "text/html" };

  // ── سنجش حیات سشن ──
  const dash = await mktFetch("https://melketun.app/dashboard", { headers: H, redirect: "manual", timeoutMs: 25000 });
  log(`سشن خزانه: GET /dashboard → HTTP ${dash.status} (${dash.via})`);
  if (dash.status !== 200) { log("سشن مرده — ورود تازه لازم است"); return; }

  const get = async (path: string): Promise<{ status: number; props: Record<string, unknown> | null; text: string; via: string }> => {
    const r = await mktFetch(`https://melketun.app${path}`, { headers: H, redirect: "manual", timeoutMs: 25000 });
    return { status: r.status, props: r.status === 200 ? extractInertiaProps(r.text) : null, text: r.text, via: r.via };
  };
  const rowsOf = (props: Record<string, unknown> | null, key: string): Array<Record<string, unknown>> => {
    if (!props) return [];
    const b = props[key] as { data?: Array<Record<string, unknown>> } | undefined;
    return b && Array.isArray(b.data) ? b.data : [];
  };
  const metaOf = (props: Record<string, unknown> | null, key: string): Record<string, unknown> => {
    if (!props) return {};
    const b = props[key] as { meta?: Record<string, unknown> } | undefined;
    return b?.meta ?? {};
  };

  // ═══ ۱) دفترچهٔ تماس‌ها — صفحات کامل ═══
  log("\n══ ۱) /contacts/all — صفحات کامل ══");
  for (let page = 1; page <= 8; page++) {
    const r = await get(`/contacts/all?page=${page}`);
    if (r.status !== 200) { log(`  page ${page} → HTTP ${r.status}`); break; }
    const rows = rowsOf(r.props, "contacts");
    const meta = metaOf(r.props, "contacts");
    if (rows.length === 0) { log(`  page ${page} → خالی (پایان)`); break; }
    log(`  page ${page} → ${rows.length} ردیف · meta.last_page=${(meta as { last_page?: number }).last_page ?? "?"} · کلیدها: ${Object.keys(rows[0]).join(",")}`);
    if (page === 1) log(`  نمونه: ${JSON.stringify(rows[0]).slice(0, 300)}`);
    if (page === 1) writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/contacts-all-p1.json", JSON.stringify(r.props, null, 1), "utf8");
    await sleep(3000);
  }

  // ═══ ۲) contacts/filings — دفترچهٔ مالکانِ فایل‌ها (طلایی؟) ═══
  log("\n══ ۲) /contacts/filings — تمام صفحات ══");
  for (let page = 1; page <= 8; page++) {
    const r = await get(`/contacts/filings?page=${page}`);
    if (r.status !== 200) { log(`  page ${page} → HTTP ${r.status}`); break; }
    const rows = rowsOf(r.props, "contacts");
    const meta = metaOf(r.props, "contacts");
    if (rows.length === 0) { log(`  page ${page} → خالی (پایان)`); break; }
    log(`  page ${page} → ${rows.length} ردیف · meta.last_page=${(meta as { last_page?: number }).last_page ?? "?"} · کلیدها: ${Object.keys(rows[0]).join(",")}`);
    if (page === 1) {
      log(`  نمونه‌ها: ${rows.slice(0, 3).map((x) => JSON.stringify(x).slice(0, 200)).join(" | ")}`);
      writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/contacts-filings-p1.json", JSON.stringify(r.props, null, 1), "utf8");
    }
    await sleep(3000);
  }

  // ═══ ۳) contacts/potentials — دفترچهٔ متقاضیان (طلایی گام دوم؟) ═══
  log("\n══ ۳) /contacts/potentials — تمام صفحات ══");
  for (let page = 1; page <= 8; page++) {
    const r = await get(`/contacts/potentials?page=${page}`);
    if (r.status !== 200) { log(`  page ${page} → HTTP ${r.status}`); break; }
    const rows = rowsOf(r.props, "contacts");
    const meta = metaOf(r.props, "contacts");
    if (rows.length === 0) { log(`  page ${page} → خالی (پایان)`); break; }
    log(`  page ${page} → ${rows.length} ردیف · meta.last_page=${(meta as { last_page?: number }).last_page ?? "?"} · کلیدها: ${Object.keys(rows[0]).join(",")}`);
    if (page === 1) {
      log(`  نمونه‌ها: ${rows.slice(0, 3).map((x) => JSON.stringify(x).slice(0, 200)).join(" | ")}`);
      writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/contacts-potentials-p1.json", JSON.stringify(r.props, null, 1), "utf8");
    }
    await sleep(3000);
  }

  // ═══ ۴) نمای filings — ردیف زنده + meta ═══
  log("\n══ ۴) /Melketunfilingplus — ساختار ردیف امروز ══");
  {
    const r = await get("/Melketunfilingplus");
    const rows = rowsOf(r.props, "filings");
    const meta = metaOf(r.props, "filings");
    log(`  HTTP ${r.status} · ${rows.length} ردیف · meta=${JSON.stringify(meta).slice(0, 220)}`);
    if (rows.length > 0) {
      log(`  کلیدهای ردیف: ${Object.keys(rows[0]).join(",")}`);
      log(`  ردیف کامل نمونه: ${JSON.stringify(rows[0]).slice(0, 500)}`);
      writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/filings-p1-row.json", JSON.stringify(rows[0], null, 1), "utf8");
      // پوشش مالک در همین صفحه
      const withOwner = rows.filter((x) => String(x.ownerName ?? "").trim() !== "");
      const withPhone = rows.filter((x) => String(x.phone ?? "").trim() !== "");
      log(`  در همین صفحه: ownerName=${withOwner.length}/${rows.length} · phone=${withPhone.length}/${rows.length}`);
    }
    await sleep(3000);
  }

  // ═══ ۵) myFilings — ساختار غنی‌سازی مالک ═══
  log("\n══ ۵) /myFilings — ساختار ══");
  {
    const r = await get("/myFilings");
    const rows = rowsOf(r.props, "myFilings");
    log(`  HTTP ${r.status} · ${rows.length} ردیف`);
    if (rows.length > 0) {
      log(`  کلیدها: ${Object.keys(rows[0]).join(",")}`);
      log(`  نمونه: ${JSON.stringify(rows[0]).slice(0, 400)}`);
      writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/myfilings-p1.json", JSON.stringify(rows.slice(0, 5), null, 1), "utf8");
    }
    await sleep(3000);
  }

  // ═══ ۶) مسیرهای جزئیات filings ═══
  log("\n══ ۶) مسیرهای جزئیات filings ══");
  const firstFiling = rowsOf((await get("/Melketunfilingplus")).props, "filings")[0] as { id?: string; code?: string } | undefined;
  await sleep(3000);
  if (firstFiling) {
    const id = String(firstFiling.id ?? "");
    const code = String(firstFiling.code ?? "");
    for (const [label, path] of [
      ["show/id", `/Melketunfilingplus/show/${id}`],
      ["detail/id", `/Melketunfilingplus/detail/${id}`],
      ["edit/id", `/Melketunfilingplus/edit/${id}`],
      ["code", `/Melketunfilingplus/${code}`],
      ["filing-show", `/filing/show/${id}`],
    ] as const) {
      const r = await get(path);
      const hasProps = r.props && Object.keys(r.props).some((k) => !["errors", "name", "quote", "auth"].includes(k));
      log(`  ${label} (${path}) → HTTP ${r.status} · props دارد: ${hasProps ? "بله" : "نه"} · len=${r.text.length}`);
      if (r.status === 200 && hasProps) {
        writeFileSync(`/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/filing-detail-${label.replace("/", "-")}.json`, JSON.stringify(r.props, null, 1), "utf8");
        const k = Object.keys(r.props).filter((x) => !["errors", "name", "quote", "auth"].includes(x));
        log(`    کلیدهای props: ${k.join(",")}`);
        for (const key of k) {
          const v = (r.props as Record<string, unknown>)[key];
          if (v && typeof v === "object" && !Array.isArray(v)) {
            const s = JSON.stringify(v);
            if (s && s.length > 10 && s.length < 3000) log(`    ${key}: ${s.slice(0, 600)}`);
          }
        }
      }
      await sleep(3000);
    }
  }

  // ═══ ۷) جستجوی filings ═══
  log("\n══ ۷) جستجوی filings ══");
  for (const [label, path] of [
    ["search/فروش/1", "/Melketunfilingplus/search/فروش/1"],
    ["search?q=", "/Melketunfilingplus/search?q=%D9%81%D8%B1%D9%88%D8%B4"],
  ] as const) {
    const r = await get(path);
    const rows = rowsOf(r.props, "filings");
    log(`  ${label} → HTTP ${r.status} · ${rows.length} ردیف${rows.length ? ` · کلیدها: ${Object.keys(rows[0]).join(",")}` : ""}`);
    await sleep(3000);
  }

  // ═══ ۸) سایر ماژول‌های محتمل ═══
  log("\n══ ۸) ماژول‌های محتمل دیگر ══");
  for (const [label, path, propKey] of [
    ["customers", "/customers", "customers"],
    ["accounts", "/accounts", "accounts"],
    ["leads-full", "/leads", "leads"],
    ["submissions", "/submissions", "submissions"],
    ["office", "/office", "office"],
    ["archive", "/MelketunfilingplusArchive", "filings"],
    ["archive2", "/Archive", "archive"],
  ] as const) {
    const r = await get(path);
    const ok = r.status === 200 && r.props;
    const keys = ok ? Object.keys(r.props as Record<string, unknown>).filter((k) => !["errors", "name", "quote", "auth"].includes(k)) : [];
    log(`  ${label} (${path}) → HTTP ${r.status} · کلیدهای داده: ${keys.join(",") || "—"}`);
    await sleep(3000);
  }

  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-mkt-deep-recon.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}

main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-mkt-deep-recon.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
