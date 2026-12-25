#!/usr/bin/env bun
/**
 * DIR-DEEP-DISCOVERY-001 · فاز ۳ (P0) — تجسس فراژرف ASH (آشیانه)
 * ---------------------------------------------------------------------------
 * الف) هشدار صریح مالک: سشن ASH در خزانه نیست → ASH_OTP_REQUIRED (صادقانه)؛
 *      پیام یک‌خطی مالک در گزارش ثبت می‌شود؛ بقیهٔ فاز (عمومی) اجرا می‌شود.
 * ب) تجسس عمومی: صفحات پنهان‌تر (sitemap.xml · robots.txt · Property/Search ·
 *      Property/Latest · Property/Featured · Advisors/Search · Advisors/Top ·
 *      Request/*) — پروب زنده با ثبت AuditLog (قانون ۲۰).
 * ج) تکمیل غنی‌سازی جزئیات ۴٬۷۷۷ آگهی تا ۱۰۰٪ (resumable — فقط باقیمانده).
 * خروجی: download/DIR-DEEP-DISCOVERY-001/ASH-discovery-report.json
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT = "download/DIR-DEEP-DISCOVERY-001/ASH-discovery-report.json";
const BASE = "https://ashyaneh.co";
const AUDIT_CODE = "ASH_DEEP_DISCOVERY";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function audit(detail: string) {
  await db.auditLog.create({ data: { action: AUDIT_CODE, actor: "GLM", detail, createdAt: new Date() } } as never).catch(() => {});
}

async function probePage(path: string): Promise<{ path: string; status: number; ms: number; size: number; note: string; title: string | null; listingCards: number | null; advisorCards: number | null }> {
  const t0 = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const res = await fetch(`${BASE}${path}`, { headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" }, redirect: "follow", signal: controller.signal });
    const html = await res.text();
    const ms = Math.round(performance.now() - t0);
    const title = html.match(/<title[^>]*>([^<]{1,120})</i)?.[1]?.trim() ?? null;
    const listingCards = (html.match(/class="[^"]*(?:listing|property-item|estate-card)[^"]*"/gi) ?? []).length || null;
    const advisorCards = (html.match(/class="[^"]*advisor[^"]*"/gi) ?? []).length || null;
    const isSitemap = path.endsWith(".xml");
    const urls = isSitemap ? (html.match(/<loc>/g) ?? []).length : null;
    return {
      path, status: res.status, ms, size: html.length, title,
      listingCards, advisorCards,
      note: res.status === 200
        ? isSitemap ? `sitemap با ${urls} نشانی` : `صفحهٔ زنده (${html.length.toLocaleString("fa-IR")} نویسه)`
        : res.status === 404 ? "موجود نیست" : res.status === 302 || res.status === 301 ? "ریدایرکت (پشت login)" : `HTTP ${res.status}`,
      ...(isSitemap ? { urlCount: urls } : {}),
    } as ReturnType<typeof probePage>;
  } catch (e) {
    return { path, status: 0, ms: Math.round(performance.now() - t0), size: 0, note: `شبکه: ${e instanceof Error ? e.message.slice(0, 60) : "خطا"}`, title: null, listingCards: null, advisorCards: null };
  } finally { clearTimeout(timer); }
}

async function main() {
  console.log("═══ DIR-DEEP-DISCOVERY-001 · فاز ۳ — تجسس فراژرف ASH ═══");

  /* الف) وضعیت سشن خزانه — OTP */
  const session = await db.departmentSession.findUnique({ where: { department: "ashyaneh" } });
  const otpConnected = !!session;
  const otpMessage = otpConnected
    ? "سشن ASH موجود است — مسیر داشبورد قابل اجراست"
    : "ASH_OTP_REQUIRED — برای تکمیل ASH، لطفاً از تنظیمات ← توکن سامانه‌ها ← کارت ASH، با شمارهٔ 09148412583 و کد پیامکی، یک‌بار اتصال بفرمایید.";
  console.log(otpMessage);
  await audit(`session:ashyaneh:${otpConnected ? "active" : "ASH_OTP_REQUIRED"}:0:0`);

  /* ب) تجسس صفحات عمومی پنهان */
  const candidates = [
    "/sitemap.xml", "/robots.txt",
    "/Property/Search", "/Property/Latest", "/Property/Featured",
    "/Advisors/Search", "/Advisors/Top", "/Advisors",
    "/Request", "/Request/List", "/Request/Search",
    "/Property", "/Property/List",
    "/Dashboard/Properties", "/Dashboard/VisitRequests", // پشت login — انتظار ریدایرکت
  ];
  const probes = [];
  for (const p of candidates) {
    const r = await probePage(p);
    probes.push(r);
    await audit(`${r.path}:${r.status}:${r.listingCards ?? r.advisorCards ?? 0}:${r.ms}ms · ${r.note}`);
    console.log(`  ${r.status} ${p} → ${r.note}`);
    await sleep(1500); // قانون ۱۳
  }

  /* ب-۲) تحلیل sitemap برای صفحات کشف‌نشده */
  let sitemapFindings: string[] = [];
  const sitemapProbe = probes.find((p) => p.path === "/sitemap.xml" && p.status === 200);
  if (sitemapProbe) {
    try {
      const res = await fetch(`${BASE}/sitemap.xml`, { headers: { "User-Agent": UA } });
      const xml = await res.text();
      const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
      const prefixes = new Map<string, number>();
      for (const loc of locs) {
        const u = new URL(loc);
        const seg = u.pathname.split("/").filter(Boolean);
        const pref = seg.length > 0 ? "/" + seg.slice(0, seg[0].match(/^\d+$/) ? 2 : 1).join("/") : "/";
        prefixes.set(pref, (prefixes.get(pref) ?? 0) + 1);
      }
      sitemapFindings = [...prefixes.entries()].map(([k, v]) => `${k} ×${v}`);
      await audit(`sitemap:analysis:${locs.length}:0 — ${sitemapFindings.slice(0, 10).join(" · ")}`);
      console.log("  sitemap:", sitemapFindings.join(" · ").slice(0, 300));
    } catch { /* صادقانه */ }
  }

  /* ج) تکمیل غنی‌سازی جزئیات تا ۱۰۰٪ */
  const before = await db.propertyRecord.count({ where: { tenantId: "ashyaneh", detailsJson: { contains: '"detailEnriched":true' } } } as never);
  const total = await db.propertyRecord.count({ where: { tenantId: "ashyaneh" } } as never);
  console.log(`\nغنی‌سازی: ${before}/${total} تکمیل شده — ادامهٔ باقیمانده…`);
  const { enrichAshyanehDetails } = await import("../../src/lib/integrations/ashyaneh/ashyaneh-public-site");
  let enrichResult: { scanned: number; patched: number; failed: number; done: boolean; errors: string[] } = { scanned: 0, patched: 0, failed: 0, done: true, errors: [] };
  if (before < total) {
    enrichResult = await enrichAshyanehDetails(db, {
      batchLimit: 60,
      audit: (a) => { void audit(`${a.endpoint}:${a.status}:${a.row_count}:${a.duration_ms}ms`); },
    } as never);
    await audit(`enrich:batch:200:${enrichResult.patched}:0 — scanned=${enrichResult.scanned} · patched=${enrichResult.patched} · failed=${enrichResult.failed}`);
  }
  const after = await db.propertyRecord.count({ where: { tenantId: "ashyaneh", detailsJson: { contains: '"detailEnriched":true' } } } as never);

  /* گزارش */
  const report = {
    directive: "DIR-DEEP-DISCOVERY-001", phase: "3 — ASH", at: new Date().toISOString(),
    otp: { connected: otpConnected, blocker: otpConnected ? null : "ASH_OTP_REQUIRED", messageToOwner: otpMessage },
    publicDiscovery: {
      probed: probes.length,
      live200: probes.filter((p) => p.status === 200).map((p) => p.path),
      redirectLogin: probes.filter((p) => p.status === 301 || p.status === 302).map((p) => `${p.path} (${p.status})`),
      notFound404: probes.filter((p) => p.status === 404).map((p) => p.path),
      sitemapStructure: sitemapFindings,
      probes,
    },
    enrichment: { before, after, total, coveragePercent: Math.round((after / total) * 1000) / 10, batchResult: enrichResult },
    honestNotes: [
      "M2 (درخواست‌های بازدید) پشت login است (/Dashboard/VisitRequests) — تا اتصال OTP مالک بلاک (قانون ۱۶)",
      "M1 مالک واقعی پشت login است (/Dashboard/Properties) — همان قید",
      "غنی‌سازی عمومی جزئیات — مسیر مجاز و زنده",
    ],
  };
  await Bun.write(OUT, JSON.stringify(report, null, 2));
  await audit(`report:${OUT}:200:${after}:0 — غنی‌سازی ${before}→${after}/${total}`);
  console.log(`\n═══ خلاصه ASH: زنده=${report.publicDiscovery.live200.length} · غنی‌سازی ${before}→${after}/${total} (${report.enrichment.coveragePercent}%)`);
  console.log(otpMessage);
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
