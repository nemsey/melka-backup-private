#!/usr/bin/env bun
/**
 * DIR-DEEP-DISCOVERY-001 · فاز ۱/۲ (P0) — تجسس فراژرف KSH/RLM
 * ---------------------------------------------------------------------------
 * جاروی کامل اندپوینت‌های GET (از اسپک Swagger رسمی سامانه) + کاندیدهای حکم،
 * با «هدر Bearer خالص» (ترمیم ریشه‌ای DIR-KSH-RLM-MASTER-001: چسبیدن
 * X-Site-Token به Bearer باعث ۴۰۳ کاذب می‌شد) + قانون ۱۳ (تأخیر ۳ث بین
 * اندپوینت‌ها) + قانون ۲۰ (AuditLog: endpoint:status:rows:ms) + قانون ۱۶
 * (صفر جعل — پاسخ خالی/۴۰۳ صادقانه ثبت می‌شود).
 *
 * اجرا: bun scripts/dir-deep-discovery-001/ksh-rlm-deep-sweep.ts <kalanshahr|royalmelk>
 * خروجی: download/DIR-DEEP-DISCOVERY-001/<KSH|RLM>-discovery-report.json
 */
import { PrismaClient } from "@prisma/client";
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";
import { getJahatDepartment } from "../../src/lib/integrations/jahat/departments";
import { refreshVaultSessionTokens } from "../../src/lib/integrations/jahat/owner-discovery";

const db = new PrismaClient();
const deptKey = (process.argv[2] ?? "kalanshahr") as "kalanshahr" | "royalmelk";
const dept = getJahatDepartment(deptKey);
if (!dept) { console.error("دپارتمان نامعتبر"); process.exit(1); }
const AUDIT_CODE = deptKey === "kalanshahr" ? "KSH_DEEP_DISCOVERY" : "RLM_DEEP_DISCOVERY";
const REPORT = `download/DIR-DEEP-DISCOVERY-001/${deptKey === "kalanshahr" ? "KSH" : "RLM"}-discovery-report.json`;
const SPEC = `download/DIR-USER-SCOPE-EXTRACTION/swagger/${deptKey}-openapi.json`;
const STEALTH_ENDPOINT_MS = 3000; // قانون ۱۳
const READ_LIKE_POST = /(get|list|search|find|report|export|statistic|count|filter)/i;

interface ProbeRow {
  path: string; method: string; status: number; ms: number; rows: number | null;
  contactFields: string[]; keys: string; note: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function contactFieldHits(body: string): string[] {
  const hits = new Set<string>();
  const patterns = [/"(ownerName|ownerMobile|ownerPhone|customerName|customerMobile|customerPhone|requesterName|requesterPhone|phoneNumber|mobile|applicantName|applicantMobile|clientName|clientPhone|contactName)"/];
  for (const re of patterns) for (const m of body.matchAll(new RegExp(re.source, "gi"))) if (m[1]) hits.add(m[1]);
  return [...hits];
}

function countRows(j: unknown): number | null {
  if (Array.isArray(j)) return j.length;
  if (j && typeof j === "object") {
    const o = j as Record<string, unknown>;
    for (const k of ["data", "list", "items", "result", "rows", "estates", "requests", "records"]) {
      if (Array.isArray(o[k])) return (o[k] as unknown[]).length;
      if (o[k] && typeof o[k] === "object" && Array.isArray((o[k] as Record<string, unknown>).list)) {
        return ((o[k] as Record<string, unknown>).list as unknown[]).length;
      }
    }
  }
  return null;
}

function sampleRows(j: unknown, n = 5): unknown[] {
  let arr: unknown[] | null = null;
  if (Array.isArray(j)) arr = j;
  else if (j && typeof j === "object") {
    const o = j as Record<string, unknown>;
    for (const k of ["data", "list", "items", "result", "rows", "estates", "requests", "records"]) {
      if (Array.isArray(o[k])) { arr = o[k] as unknown[]; break; }
      if (o[k] && typeof o[k] === "object" && Array.isArray((o[k] as Record<string, unknown>).list)) {
        arr = (o[k] as Record<string, unknown>).list as unknown[]; break;
      }
    }
  }
  if (!arr) return [];
  return arr.slice(0, n);
}

function topKeys(body: string): string {
  try {
    const j = JSON.parse(body) as Record<string, unknown>;
    const walk = (v: unknown, depth = 0): string[] => {
      if (depth > 1 || v === null || typeof v !== "object") return [];
      if (Array.isArray(v)) return v.length > 0 && typeof v[0] === "object" ? Object.keys(v[0] as object).slice(0, 18).map((k) => `[].${k}`) : [];
      return Object.entries(v).flatMap(([k, val]) => [k, ...(typeof val === "object" && val !== null ? walk(val, depth + 1).map((x) => `${k}.${x}`) : [])]).slice(0, 40);
    };
    return walk(j).join(",").slice(0, 500);
  } catch {
    const sample = [...body.matchAll(/"([A-Za-z_][A-Za-z0-9_]{2,24})"\s*:/g)].map((m) => m[1]);
    return sample.length > 0 ? `(regex) ${[...new Set(sample)].slice(0, 20).join(",")}` : "(unparseable)";
  }
}

async function probe(path: string, method: "GET" | "POST", token: string | null): Promise<ProbeRow> {
  const t0 = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    // مسیر عمومی (public/sms) هرگز توکن نمی‌گیرد — گارد v2 مسیر بی‌هویت را با توکن ۴۰۱ می‌کند
    const isPublicPath = /^\/api\/v1\/(public|sms)\//.test(path) || path.includes("/public/");
    const headers: Record<string, string> = { Accept: "application/json", "Content-Type": "application/json" };
    if (token && !isPublicPath) {
      // هدر خالص — ترمیم DIR-KSH-RLM-MASTER-001 (بدون X-Site-Token چسبیده)
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(`${dept!.apiBase}${path}`, {
      method,
      signal: controller.signal,
      cache: "no-store",
      headers,
      ...(method === "POST" ? { body: JSON.stringify({ page: 1, limit: 10 }) } : {}),
    });
    const ms = Math.round(performance.now() - t0);
    const text = await res.text();
    let j: unknown = null;
    try { j = JSON.parse(text); } catch { /* html */ }
    const rows = res.ok ? countRows(j) : null;
    const fields = res.ok ? contactFieldHits(text) : [];
    const note = res.ok
      ? (rows === 0 ? "۲۰۰ ولی استخر خالی (صادقانه)" : rows && rows > 0 ? `داده! ${rows} ردیف` : "۲۰۰ — شیء/بدون فهرست")
      : res.status === 403 ? "role_limited (نقش USER)"
      : res.status === 401 ? "auth رد شد"
      : res.status === 404 ? "مسیر موجود نیست"
      : `HTTP ${res.status}`;
    return {
      path, method, status: res.status, ms, rows,
      contactFields: fields, keys: res.ok ? topKeys(text).slice(0, 300) : "", note,
      ...(res.ok && rows && rows > 0 ? { sample: sampleRows(j) } : {}),
    } as ProbeRow;
  } catch (e) {
    return { path, method, status: 0, ms: Math.round(performance.now() - t0), rows: null, contactFields: [], keys: "", note: `شبکه: ${e instanceof Error ? e.message.slice(0, 80) : "خطا"}` };
  } finally { clearTimeout(timer); }
}

async function audit(detail: string) {
  await db.auditLog.create({ data: { action: AUDIT_CODE, actor: "GLM", detail, createdAt: new Date() } } as never);
}

async function main() {
  console.log(`═══ DIR-DEEP-DISCOVERY-001 · تجسس فراژرف ${dept!.fa} (${deptKey}) ═══`);
  /* تمدید زنجیرهٔ توکن (accessToken عمرِ دقایقی دارد) — پیش از جارو */
  const rotated = await refreshVaultSessionTokens(db, deptKey).catch(() => null);
  const session = rotated
    ? { token: rotated.accessToken, via: "rest-login+refresh", expiresAt: rotated.expiresAt }
    : await readMotherSession(db, deptKey);
  if (!session?.token) {
    await audit(`gate:session:missing:0:0 — سشن خزانه ندارد؛ فاز متوقف (صداقت قانون ۱۶)`);
    console.error("سشن خزانه ندارد — ابتدا از کارت توکن سامانه‌ها متصل کنید");
    process.exit(2);
  }
  const expIn = Math.round(((session.expiresAt ?? 0) - Date.now()) / 60000);
  console.log(`سشن: via=${session.via} · انقضا در ${expIn} دقیقه${rotated ? " (چرخش تازه)" : ""}`);

  /* ۱) نمونهٔ شناسهٔ املاک برای پارامترهای مسیر */
  let sampleIds: string[] = [];
  try {
    const r = await fetch(`${dept!.apiBase}/api/v1/public/estate/search?page=1&limit=5`, { headers: { Accept: "application/json" } });
    const j = (await r.json()) as { data?: Array<{ id?: string; estateCode?: string }> };
    sampleIds = (j.data ?? []).map((x) => String(x.id ?? x.estateCode ?? "")).filter(Boolean).slice(0, 3);
    console.log("نمونه شناسه:", sampleIds.join(", ") || "—");
  } catch { /* ادامه بدون نمونه */ }

  /* ۲) ساخت فهرست اندپوینت‌ها از Swagger */
  const spec = JSON.parse(await Bun.file(SPEC).text()) as { paths: Record<string, Record<string, unknown>> };
  const targets: Array<{ path: string; method: "GET" | "POST" }> = [];
  for (const [path, ops] of Object.entries(spec.paths)) {
    for (const [method] of Object.entries(ops)) {
      if (method === "get") targets.push({ path, method: "GET" });
      else if (method === "post" && READ_LIKE_POST.test(path)) targets.push({ path, method: "POST" });
    }
  }
  console.log(`اسپک: ${Object.keys(spec.paths).length} مسیر · پروب‌شونده: ${targets.length}`);

  /* ۳) جارو با تأخیر پنهانی + تمدید میان‌راه در صورت رشتهٔ ۴۰۱ */
  const rows: ProbeRow[] = [];
  const started = Date.now();
  let liveToken: string = session.token;
  let renewals = 0;
  let last401Streak = 0;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (last401Streak >= 5 && renewals < 3) {
      const again = await refreshVaultSessionTokens(db, deptKey).catch(() => null);
      if (again?.accessToken) {
        liveToken = again.accessToken;
        renewals++;
        console.log(`  ↻ تمدید میان‌راه توکن (#${renewals})`);
      }
      last401Streak = 0;
    }
    let realPath = t.path;
    for (const p of [...t.path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1])) {
      const sample = /estate|uuid|file|id/i.test(p) && sampleIds.length > 0 ? sampleIds[0] : "1";
      realPath = realPath.replace(`{${p}}`, sample);
    }
    const r = await probe(realPath, t.method, liveToken);
    rows.push(r);
    last401Streak = r.status === 401 ? last401Streak + 1 : 0;
    await audit(`${r.method} ${r.path}:${r.status}:${r.rows ?? 0}:${r.ms}ms · ${r.note}`);
    if (i % 10 === 0 || r.rows) console.log(`  [${i + 1}/${targets.length}] ${r.status} ${r.path} → ${r.note}`);
    await sleep(STEALTH_ENDPOINT_MS);
  }

  /* ۴) آزمون‌های ویژهٔ حکم — صفحه‌بندی/فیلتر (فاز ۲: RLM کامل‌تر از ۸۱) */
  const specials: string[] = [];
  if (deptKey === "royalmelk") {
    specials.push(
      "/api/v1/clientEstateRequest/pending?page=1&limit=100",
      "/api/v1/clientEstateRequest/pending?page=2&limit=100",
      "/api/v1/clientEstateRequest/getList?page=1&limit=100",
      "/api/v1/clientEstateRequest/getList?status=pending",
      "/api/v1/clientEstateRequest/getList?status=approved",
      "/api/v1/clientEstateRequest/getList?status=rejected",
      "/api/v1/clientEstateRequest/getList?status=all",
    );
  }
  const specialRows: ProbeRow[] = [];
  for (const s of specials) {
    const r = await probe(s, "GET", liveToken);
    specialRows.push(r);
    await audit(`SPECIAL ${r.path}:${r.status}:${r.rows ?? 0}:${r.ms}ms`);
    console.log(`  [ویژه] ${r.status} ${s} → ${r.note} (${r.rows ?? 0} ردیف)`);
    await sleep(STEALTH_ENDPOINT_MS);
  }

  /* ۵) گزارش */
  const ok200 = rows.filter((r) => r.status === 200);
  const withData = rows.filter((r) => (r.rows ?? 0) > 0);
  const report = {
    directive: "DIR-DEEP-DISCOVERY-001", phase: deptKey === "kalanshahr" ? "1 — KSH" : "2 — RLM",
    at: new Date().toISOString(), apiBase: dept!.apiBase,
    session: { via: session.via, tokenRenewals: renewals, expiresAt: new Date(session.expiresAt ?? Date.now()).toISOString(), tokenRole: "USER (حساب مالک)" },
    sweep: {
      specPaths: Object.keys(spec.paths).length, probed: rows.length,
      ok200: ok200.length, withData: withData.length,
      roleLimited: rows.filter((r) => r.status === 403).length,
      notFound: rows.filter((r) => r.status === 404).length,
      durationSec: Math.round((Date.now() - started) / 1000),
    },
    successfulEndpoints: ok200.map((r) => ({ path: r.path, method: r.method, rows: r.rows, contactFields: r.contactFields, keys: r.keys })),
    dataEndpoints: withData.map((r) => ({ path: r.path, method: r.method, rows: r.rows, contactFields: r.contactFields, sample: (r as ProbeRow & { sample?: unknown }).sample ?? [] })),
    specialTests: specialRows,
    honestFailures: {
      roleLimited403: rows.filter((r) => r.status === 403).map((r) => r.path),
      empty200: rows.filter((r) => r.rows === 0).map((r) => r.path),
      networkErrors: rows.filter((r) => r.status === 0).map((r) => `${r.path} (${r.note})`),
    },
    allProbes: rows.map((r) => ({ m: r.method, p: r.path, s: r.status, rows: r.rows, ms: r.ms, note: r.note })),
  };
  await Bun.write(REPORT, JSON.stringify(report, null, 2));
  await audit(`report:${REPORT}:200:${withData.length}:0 — ok200=${ok200.length} · withData=${withData.length} · roleLimited=${report.sweep.roleLimited}`);
  console.log(`\n═══ خلاصه ${dept!.fa}: ok200=${ok200.length} · با داده=${withData.length} · role_limited=${report.sweep.roleLimited} · ۴۰۴=${report.sweep.notFound}`);
  for (const d of withData) console.log(`  💧 ${d.path} → ${d.rows} ردیف ${d.contactFields.length ? "· فیلد تماس: " + d.contactFields.join(",") : ""}`);
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error("خطا:", e);
  await db.auditLog.create({ data: { action: AUDIT_CODE, actor: "GLM", detail: `fatal:${String(e).slice(0, 150)}`, createdAt: new Date() } } as never).catch(() => {});
  process.exit(1);
});
