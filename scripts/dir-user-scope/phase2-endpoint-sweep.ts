/**
 * DIR-USER-SCOPE-EXTRACTION · فاز ۲ (P0) — جاروب سیستماتیک اندپوینت‌های Swagger
 * ---------------------------------------------------------------------------
 * «تمام ۲۴۷ اندپوینت سوئیت جهات با توکن‌های موجود تست شود» + گروه‌بندی:
 *   الف) public (بدون توکن) · ب) user-auth (با توکن خزانه) · ج) admin
 * برای هر تست: وضعیت HTTP + وجود فیلدهای مالک/متقاضی/تماس در پاسخ ثبت می‌شود.
 * فرضیهٔ شورا نیز آزموده می‌شود: «اندپوینت‌های عمومی با توکن معتبر، فیلدهای
 * بیشتری برمی‌گردانند» → پاسخ عمومی و توکن‌دار هر اندپوینت عمومی diff می‌شود.
 * قانون ۲۰: هر تست در AuditLog (action=USER_SCOPE_SWEEP) با timestamp ثبت می‌شود.
 * قانون ۱۶: اندپوینت‌های جهندهٔ داده (PUT/PATCH/DELETE) «خوانده» نمی‌شوند — استخراج
 * فقط-خواندنی است؛ علت skip صادقانه ثبت می‌شود.
 * خروجی: download/DIR-USER-SCOPE-EXTRACTION/phase2-endpoint-sweep.json
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";
import { getJahatDepartment } from "../../src/lib/integrations/jahat/departments";
import { db } from "../../src/lib/db";

const OUT = "download/DIR-USER-SCOPE-EXTRACTION/phase2-endpoint-sweep.json";

/* ─── کمکی‌ها ─── */

async function auditSweep(detail: string): Promise<void> {
  try {
    await db.auditLog.create({
      data: { action: "USER_SCOPE_SWEEP", actor: "dir-user-scope-extraction/phase2", detail: `${new Date().toISOString()} :: ${detail}` },
    });
  } catch { /* شاهد JSON حفظ می‌شود (قانون ۱۸) */ }
}

async function fetchJson(url: string, init: RequestInit, timeoutMs = 14_000): Promise<{ status: number; body: string; ms: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    const res = await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
    const body = (await res.text()).slice(0, 120_000);
    return { status: res.status, body, ms: Date.now() - t0 };
  } catch (err) {
    return { status: 0, body: `NETWORK ${err instanceof Error ? err.message : ""}`, ms: Date.now() - t0 };
  } finally {
    clearTimeout(timer);
  }
}

/** فیلدهای مالک/متقاضی/تماس در پاسخ؟ (فاز ۲ حکم: owner/customer/contactName) */
function contactFieldHits(body: string): string[] {
  const hits = new Set<string>();
  const patterns = [
    /"(ownerName|ownerMobile|ownerPhone)"\s*:/i,
    /"(customerName|customerMobile|customerPhone)"\s*:/i,
    /"(requesterName|requesterPhone)"\s*:/i,
    /"(phoneNumber)"\s*:/i,
    /"(mobile|contactName|contact_phone)"\s*:/i,
    /"(clientName|clientPhone)"\s*:/i,
  ];
  for (const re of patterns) {
    const m = body.match(re);
    if (m && typeof m[1] === "string") hits.add(m[1]);
  }
  return [...hits];
}

/** کلیدهای سطح-بالا/دادهٔ پاسخ برای diff عمومی/توکن‌دار (تابع در برابر پاسخ‌های بزرگ بریده‌شده) */
function topKeys(body: string): string {
  try {
    const j = JSON.parse(body) as Record<string, unknown>;
    const dataKeys = (v: unknown, depth = 0): string[] => {
      if (depth > 2 || v === null || typeof v !== "object") return [];
      if (Array.isArray(v)) return v.length > 0 && typeof v[0] === "object" ? Object.keys(v[0] as object).slice(0, 30).map((k) => `[].${k}`) : [];
      return Object.entries(v).flatMap(([k, val]) => [k, ...(typeof val === "object" && val !== null ? dataKeys(val, depth + 1).map((x) => `${k}.${x}`) : [])]).slice(0, 60);
    };
    return dataKeys(j).join(",").slice(0, 600);
  } catch {
    // پاسخ بزرگ بریده‌شده — نمونه‌گیری کلیدها با regex (صداقت: شکل تقریبی)
    const sample = [...body.matchAll(/"([A-Za-z_][A-Za-z0-9_]{2,24})"\s*:/g)].map((m) => m[1]);
    return sample.length > 0 ? `(regex-sample) ${[...new Set(sample)].slice(0, 25).join(",")}` : "(unparseable)";
  }
}

const READ_LIKE_POST = /(get|list|search|find|report|export|statistic|count|filter|report)/i;

/* ─── اجرا برای یک سامانه ─── */

interface SweepRow {
  method: string;
  path: string;
  klass: "public" | "user-auth" | "admin-secured" | "mutative";
  status: number;
  ok: boolean;
  ms: number;
  contactFields: string[];
  keys: string;
  extraFieldsWithToken: string | null;
  note: string;
}

async function sweepSystem(key: "kalanshahr" | "royalmelk" | "azarmelk"): Promise<{
  system: string; apiBase: string; specPaths: number; tested: number; skippedMutative: number;
  ok200: number; okWithContactFields: number; roleLimited: number; rows: SweepRow[];
  extractable: Array<{ method: string; path: string; status: number; contactFields: string[] }>;
}> {
  const dept = getJahatDepartment(key)!;
  const spec = JSON.parse(await Bun.file(`download/DIR-USER-SCOPE-EXTRACTION/swagger/${key}-openapi.json`).text()) as {
    paths: Record<string, Record<string, { security?: unknown[]; tags?: string[] }>>;
  };
  const session = await readMotherSession(null, key).catch(() => null);
  const token = session?.token ?? null;
  const base = dept.apiBase;

  // نمونه‌های واقعی برای پارامترهای مسیر (از فهرست عمومی)
  let sampleEstateIds: string[] = [];
  try {
    const probe = await fetchJson(`${base}${dept.dialect === "v1-client" ? "/api/v1/client/estate/getList?page=1&limit=5" : "/api/v1/public/estate/search?page=1&limit=5"}`, { headers: { Accept: "application/json" } });
    const j = JSON.parse(probe.body) as { data?: Array<{ id?: string; estateCode?: string }> };
    sampleEstateIds = (j.data ?? []).map((r) => String(r.id ?? r.estateCode ?? "")).filter(Boolean).slice(0, 3);
  } catch { sampleEstateIds = []; }

  const rows: SweepRow[] = [];
  let tested = 0;
  let skippedMutative = 0;

  for (const [path, ops] of Object.entries(spec.paths)) {
    for (const [method, op] of Object.entries(ops)) {
      if (!["get", "post", "put", "patch", "delete"].includes(method)) continue;
      // AZM (v1): امنیت در اسپک اعلام نشده — از پیشوند مسیر استنتاج می‌شود
      // (کشف زندهٔ همین فاز: client/dashboard/* نیازمند توکن است؛ client/iam|estate|category عمومی)
      const specSecured = Array.isArray((op as { security?: unknown[] }).security) && (op as { security?: unknown[] }).security!.length > 0;
      const isPublicByPath =
        /^\/api\/v1\/(public|sms)/.test(path) || path.includes("/public/") ||
        (dept.dialect === "v1-client" && /^\/api\/v1\/client\/(iam|estate|category|file)\//.test(path));
      const isAdminPath = /\/(admin|management|crm)\//.test(path) || /^\/api\/v1\/(admin|crm)/.test(path);
      let klass: SweepRow["klass"];
      if (method === "put" || method === "patch" || method === "delete") klass = "mutative";
      else if (specSecured || (dept.dialect === "v1-client" && !isPublicByPath)) klass = isAdminPath && !specSecured && dept.dialect === "v1-client" ? "admin-secured" : "user-auth";
      else klass = "public";

      if (klass === "mutative") {
        skippedMutative += 1;
        rows.push({ method: method.toUpperCase(), path, klass, status: -1, ok: false, ms: 0, contactFields: [], keys: "", extraFieldsWithToken: null, note: "جهندهٔ داده (استخراج فقط-خواندنی است — قانون دادهٔ مقدس)" });
        continue;
      }
      // POST غیر-خوانا هم جهنده است (ساخت/ثبت/آپلود)
      if (method === "post" && !READ_LIKE_POST.test(path)) {
        skippedMutative += 1;
        rows.push({ method: method.toUpperCase(), path, klass, status: -1, ok: false, ms: 0, contactFields: [], keys: "", extraFieldsWithToken: null, note: "POST جهنده (ساخت/ثبت) — فقط-خواندنی skip" });
        continue;
      }

      // جایگزینی پارامترهای مسیر
      let realPath = path;
      const params = [...path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
      for (const p of params) {
        const sample = /estate|uuid|file|id/i.test(p) && sampleEstateIds.length > 0 ? sampleEstateIds[0] : "1";
        realPath = realPath.replace(`{${p}}`, sample);
      }

      const headers: Record<string, string> = { Accept: "application/json", "Content-Type": "application/json" };
      if (token && klass !== "public") {
        headers.Authorization = `Bearer ${token}`;
        headers["X-Site-Token"] = token;
      }
      // کشف زندهٔ فاز ۲: در v2 (KSH/RLM) الحاق توکنِ پیش‌احراز به مسیر عمومی، همان
      // ۴۰۱ «اعتبار نامعتبر» می‌آورد (گارد، مسیر بی‌هویت را می‌کشد) → اندپوینت
      // عمومی همیشه نخست بی‌هویت آزموده می‌شود؛ فرضیهٔ «توکن → فیلد بیشتر» به‌عنوان
      // پروب دوم فقط وقتی پاسخ بی‌هویت 200 بود.
      const init: RequestInit = method === "post" ? { method: "POST", headers, body: JSON.stringify({ page: 1, limit: 10 }) } : { method: "GET", headers };
      const withToken = klass === "public"
        ? await fetchJson(`${base}${realPath}`, { method: method === "post" ? "POST" : "GET", headers: { Accept: "application/json" } })
        : await fetchJson(`${base}${realPath}`, init);
      tested += 1;

      // فرضیهٔ شورا: اندپوینت عمومی با توکن — فیلدهای بیشتر؟ (پروب دوم)
      let extraFieldsWithToken: string | null = null;
      let publicBody: { status: number; body: string; ms: number } | null = null;
      if (klass === "public" && token && withToken.status >= 200 && withToken.status < 300) {
        publicBody = await fetchJson(`${base}${realPath}`, init);
        const keysPub = topKeys(withToken.body).split(",");
        const keysTok = topKeys(publicBody.body).split(",");
        const extra = keysTok.filter((k) => k !== "" && !keysPub.includes(k));
        if (extra.length > 0 && publicBody.status === 200) extraFieldsWithToken = extra.join(",");
      }

      const contactFields = withToken.status >= 200 && withToken.status < 300 ? contactFieldHits(withToken.body) : [];
      rows.push({
        method: method.toUpperCase(),
        path,
        klass,
        status: withToken.status,
        ok: withToken.status >= 200 && withToken.status < 300,
        ms: withToken.ms,
        contactFields,
        keys: topKeys(withToken.body).slice(0, 300),
        extraFieldsWithToken,
        note: klass === "public" && publicBody ? `بی‌هویت: ${withToken.status} · با توکن: ${publicBody.status}` : "",
      });
      await auditSweep(`${key} ${method.toUpperCase()} ${realPath} → HTTP ${withToken.status}${contactFields.length ? ` fields:${contactFields.join("|")}` : ""}${extraFieldsWithToken ? " +tokenFields" : ""}`);
    }
  }

  const okRows = rows.filter((r) => r.ok);
  const okWithContact = okRows.filter((r) => r.contactFields.length > 0);
  const roleLimited = rows.filter((r) => r.status === 401 || r.status === 403).length;
  return {
    system: key,
    apiBase: base,
    specPaths: Object.keys(spec.paths).length,
    tested,
    skippedMutative,
    ok200: okRows.length,
    okWithContactFields: okWithContact.length,
    roleLimited,
    rows,
    extractable: okWithContact.map((r) => ({ method: r.method, path: r.path, status: r.status, contactFields: r.contactFields })),
  };
}

/* ─── اجرا ─── */
const results = [];
for (const key of ["kalanshahr", "royalmelk", "azarmelk"] as const) {
  console.log(`\n===== SWEEP ${key} =====`);
  const r = await sweepSystem(key);
  console.log(`  paths=${r.specPaths} tested=${r.tested} skippedMutative=${r.skippedMutative} ok200=${r.ok200} okWithContactFields=${r.okWithContactFields} roleLimited(401/403)=${r.roleLimited}`);
  for (const e of r.extractable.slice(0, 20)) console.log(`  ✓ ${e.method} ${e.path} → ${e.status} fields=[${e.contactFields.join(",")}]`);
  results.push(r);
}

const totalTested = results.reduce((a, b) => a + b.tested, 0);
const totalExtractable = results.reduce((a, b) => a + b.extractable.length, 0);
const out = {
  directive: "DIR-USER-SCOPE-EXTRACTION · فاز ۲ — جاروب سیستماتیک اندپوینت‌های Swagger (P0)",
  at: new Date().toISOString(),
  law20: "تمام تست‌ها در AuditLog (action=USER_SCOPE_SWEEP) با timestamp و endpoint ثبت شدند",
  hypothesis: "فرضیهٔ «اندپوینت عمومی با توکن → فیلد بیشتر» برای هر اندپوینت عمومی آزموده شد (extraFieldsWithToken)",
  totals: {
    specPaths: results.reduce((a, b) => a + b.specPaths, 0),
    tested: totalTested,
    skippedMutative: results.reduce((a, b) => a + b.skippedMutative, 0),
    ok200: results.reduce((a, b) => a + b.ok200, 0),
    okWithContactFields: totalExtractable,
    roleLimited: results.reduce((a, b) => a + b.roleLimited, 0),
  },
  systems: results.map((r) => ({ ...r, rows: r.rows.length })),
  fullRows: results.flatMap((r) => r.rows.map((row) => ({ system: r.system, ...row }))),
};
await Bun.write(OUT, JSON.stringify(out, null, 2));
console.log(`\nTOTALS: tested=${totalTested} ok200=${out.totals.ok200} withContactFields=${totalExtractable} roleLimited=${out.totals.roleLimited}`);
console.log(`written: ${OUT}`);
process.exit(0);
