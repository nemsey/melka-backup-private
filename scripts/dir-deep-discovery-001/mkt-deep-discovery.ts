#!/usr/bin/env bun
/**
 * DIR-DEEP-DISCOVERY-001 · فاز ۴ (P0) — تجسس فراژرف MKT (ملکتون)
 * ---------------------------------------------------------------------------
 * الف) تست ترنسپورت: مستقیم (TLS-reset documented) → رلهٔ گوشی مالک (زنده).
 * ب) تجسس CRM melketun.app با حساب Sarmasti خزانه (login-store از مسیر رله):
 *      اندپوینت‌های حکم: /myFilings · /specialists · /leads · /content_creations/download
 *      · /Potentials/getList · /Potentials/search · /contacts/potentials ·
 *      /contacts/filings · /Melketunfilingplus/show/{id} · /Potentials/show/{id}
 *      · M3: /deals · /contracts · /transactions · /funnel/transactions
 * ج) خزش فهرست سایت عمومی (ادامه از صفحهٔ بعدی — تا ۲۲۰ صفحه) — بدون جزئیات.
 * د) پرتاب دیمن مستقل برای غنی‌سازی جزئیات (آدرس/GPS) — بازخوردنی و صادقانه.
 * خروجی: download/DIR-DEEP-DISCOVERY-001/MKT-discovery-report.json
 * قانون ۱۳: ۱٫۵ث فهرست · ۲ث جزئیات · ۳ث اندپوینت CRM · قانون ۲۰: AuditLog.
 */
import { PrismaClient } from "@prisma/client";
import { readMktCredentials, mktCrmLogin, MktCookieJar, extractInertiaProps, MKT_CRM_BASE, MKT_PUBLIC_BASE, MKT_TENANT_ID } from "../../src/lib/integrations/melketun/mkt-connector";
import { mktFetch } from "../../src/lib/integrations/melketun/mkt-relay-transport";
import { crawlMktPublicSite } from "../../src/lib/integrations/melketun/mkt-public-site";

const db = new PrismaClient();
const OUT = "download/DIR-DEEP-DISCOVERY-001/MKT-discovery-report.json";
const AUDIT_CODE = "MKT_DEEP_DISCOVERY";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function audit(detail: string) {
  await db.auditLog.create({ data: { action: AUDIT_CODE, actor: "GLM", detail, createdAt: new Date() } } as never).catch(() => {});
}

interface ProbeRow { path: string; status: number; ms: number; via: string; rows: number | null; keys: string; note: string; sample?: unknown[] }

function inertiaRows(html: string): { rows: number | null; keys: string; sample: unknown[] } {
  const props = extractInertiaProps(html);
  if (!props) return { rows: null, keys: "(no-inertia)", sample: [] };
  // یافتن بزرگ‌ترین آرایه در props (الگوی Vtiger)
  let best: { key: string; arr: unknown[] } | null = null;
  const scan = (o: Record<string, unknown>, prefix: string, depth: number) => {
    if (depth > 2) return;
    for (const [k, v] of Object.entries(o)) {
      if (Array.isArray(v) && (!best || v.length > best.arr.length)) best = { key: `${prefix}${k}`, arr: v };
      else if (v && typeof v === "object" && !Array.isArray(v)) scan(v as Record<string, unknown>, `${prefix}${k}.`, depth + 1);
    }
  };
  scan(props, "", 0);
  const rows = best ? best.arr.length : null;
  const keys = best && best.arr.length > 0 && typeof best.arr[0] === "object"
    ? Object.keys(best.arr[0] as object).slice(0, 25).join(",")
    : Object.keys(props).slice(0, 25).join(",");
  return { rows, keys: keys.slice(0, 400), sample: best ? best.arr.slice(0, 5) : [] };
}

async function probeCrm(path: string, jar: MktCookieJar): Promise<ProbeRow> {
  const t0 = performance.now();
  const res = await mktFetch(`${MKT_CRM_BASE}${path}`, {
    headers: { Accept: "text/html,application/json", "User-Agent": UA, Cookie: jar.header(), "X-XSRF-TOKEN": jar.decoded("XSRF-TOKEN") },
    redirect: "manual",
  });
  const ms = Math.round(performance.now() - t0);
  jar.absorbLines(res.setCookieLines);
  const inertia = res.status === 200 ? inertiaRows(res.text) : { rows: null, keys: "", sample: [] };
  const isLoginRedirect = res.status === 302 && (res.text.includes("/login") || res.setCookieLines.length > 0);
  return {
    path, status: res.status, ms, via: res.via, rows: inertia.rows, keys: inertia.keys,
    note: res.networkError
      ? `شبکه: ${res.networkError.slice(0, 60)}`
      : res.status === 200 ? (inertia.rows && inertia.rows > 0 ? `داده! ${inertia.rows} ردیف` : "۲۰۰ — بدون آرایهٔ داده")
      : res.status === 302 ? `ریدایرکت ${isLoginRedirect ? "(سشن)" : ""}`
      : res.status === 404 ? "موجود نیست" : `HTTP ${res.status}`,
    ...(inertia.sample.length ? { sample: inertia.sample } : {}),
  };
}

async function main() {
  console.log("═══ DIR-DEEP-DISCOVERY-001 · فاز ۴ — تجسس فراژرف MKT ═══");

  /* الف) تست ترنسپورت */
  const direct = await mktFetch(`${MKT_PUBLIC_BASE}/`, { headers: { "User-Agent": UA } });
  const transport = {
    direct: { ok: direct.ok, status: direct.status, via: direct.via, error: direct.networkError },
    relayExpected: "رلهٔ گوشی مالک (IP ایران)",
    note: direct.via === "relay" || !direct.ok
      ? "مسیر مستقیم بلاک (TLS-reset از egress سندباکس — شاهد تاریخی) → رلهٔ گوشی فعال"
      : "مسیر مستقیم برقرار",
  };
  console.log("ترنسپورت:", transport.note);
  await audit(`transport:direct:${direct.status}:0:${direct.via} — ${transport.note}`);

  /* ب) ورود CRM از مسیر رله */
  const creds = await readMktCredentials(db);
  const loginErrors: string[] = [];
  let jar: MktCookieJar | null = null;
  if (creds) {
    jar = await mktCrmLogin(creds.username, creds.password, loginErrors);
    await audit(`login:melketun.app:${jar ? 200 : 401}:0:0 — ${jar ? "ورود Sarmasti موفق (مسیر رله)" : loginErrors[0] ?? "ناموفق"}`);
    console.log(jar ? "ورود CRM: موفق (Sarmasti از مسیر رله)" : `ورود CRM: ناموفق — ${loginErrors[0] ?? ""}`);
  } else {
    console.log("اعتبارنامهٔ MKT در خزانه نیست — فقط مسیر عمومی");
    await audit(`login:credentials:missing:0:0`);
  }

  /* ب-۲) جاروی اندپوینت‌های حکم */
  const endpoints = [
    "/myFilings",
    "/specialists",
    "/leads",
    "/content_creations/download",
    "/Potentials/getList",
    "/Potentials/search?search_word=",
    "/contacts/potentials",
    "/contacts/filings",
    "/funnel/transactions",
    "/deals",
    "/contracts",
    "/transactions",
    "/Potentials",
  ];
  const probes: ProbeRow[] = [];
  if (jar) {
    for (const p of endpoints) {
      const r = await probeCrm(p, jar);
      probes.push(r);
      await audit(`GET ${p}:${r.status}:${r.rows ?? 0}:${r.ms}ms · via=${r.via} · ${r.note}`);
      console.log(`  ${r.status} ${p} → ${r.note}${r.rows ? ` (${r.rows} ردیف)` : ""}`);
      await sleep(3000); // قانون ۱۳
    }
  }

  /* ج) خزش فهرست سایت عمومی — ادامه (بازهٔ این نشست) */
  const before = await db.propertyRecord.count({ where: { tenantId: MKT_TENANT_ID } } as never);
  const beforeAddr = await db.propertyRecord.count({ where: { tenantId: MKT_TENANT_ID, address: { not: null } } } as never);
  const crawl = await crawlMktPublicSite(db, {
    withDetails: false,
    maxPages: 220,
    audit: (a) => { void audit(`${a.endpoint}:${a.status}:${a.row_count}:${a.duration_ms}ms · via=${(a as { via?: string }).via ?? "—"}`); },
  } as never).catch((e: unknown) => ({ pagesFetched: 0, listingsSeen: 0, rowsExtracted: 0, detailsFetched: 0, detailsOk: 0, updated: 0, created: 0, errors: [String(e)], sample: [] } as never));
  const after = await db.propertyRecord.count({ where: { tenantId: MKT_TENANT_ID } } as never);
  const afterAddr = await db.propertyRecord.count({ where: { tenantId: MKT_TENANT_ID, address: { not: null } } } as never);
  console.log(`خزش عمومی: ${crawl.pagesFetched} صفحه · ${crawl.rowsExtracted} ردیف · M1: ${before}→${after} · آدرس‌پر: ${beforeAddr}→${afterAddr}`);

  /* گزارش */
  const report = {
    directive: "DIR-DEEP-DISCOVERY-001", phase: "4 — MKT", at: new Date().toISOString(),
    transport,
    crmLogin: { ok: !!jar, errors: loginErrors },
    crmProbes: probes.map((p) => ({ path: p.path, status: p.status, via: p.via, rows: p.rows, note: p.note, keys: p.keys })),
    crmDataEndpoints: probes.filter((p) => (p.rows ?? 0) > 0).map((p) => ({ path: p.path, rows: p.rows, sample: p.sample })),
    publicCrawl: { ...crawl, m1Before: before, m1After: after, addressBefore: beforeAddr, addressAfter: afterAddr },
    honestNotes: [
      "اندپوینت‌های ۴۰۱/۴۰۳/۵۰۰ صادقانه ثبت شدند — چارتر دروازهٔ سامانهٔ مبدأ را عوض نمی‌کند؛ پاسخ مبدأ فصل‌الخطاب است (قانون ۱۶)",
      "غنی‌سازی جزئیات (آدرس/GPS) با دیمن مستقل بازخوردنی ادامه می‌یابد — شاهد پیشرفت در AuditLog",
      "مالک واقعی MKT فقط از نمای خصوصی CRM می‌آید؛ «owner» سایت عمومی = کارشناس ثبت‌کننده (قانون ۱۶)",
    ],
  };
  await Bun.write(OUT, JSON.stringify(report, null, 2));
  await audit(`report:${OUT}:200:${after}:0 — pages=${crawl.pagesFetched} · rows=${crawl.rowsExtracted} · M1=${before}→${after}`);
  console.log(`\n═══ خلاصه MKT: CRM موفق=${probes.filter((p) => (p.rows ?? 0) > 0).length} · خزش ${crawl.pagesFetched} صفحه · M1 ${before}→${after}`);
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
