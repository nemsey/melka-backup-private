/**
 * جمع‌آوری شواهد DIR-TOKEN-EXTRACT-001 — وضعیت نهایی کشف/خزانه/پوشش فهرست‌ها
 */
import { Database } from "bun:sqlite";
import { readFileSync, writeFileSync, mkdirSync } from "fs";

const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
const now = new Date();

const vaultRows = db.query("SELECT department, via, obtainedAt, expiresAt FROM DepartmentSession ORDER BY department").all() as any[];
const discoveries = db.query("SELECT jobId, detailJson, updatedAt FROM SyncJobState WHERE jobId LIKE 'dept-disc-%' ORDER BY jobId").all() as any[];
const m1 = db.query("SELECT tenantId, COUNT(*) as total, SUM(CASE WHEN rawOwnerName IS NOT NULL AND rawOwnerName != '' THEN 1 ELSE 0 END) as withOwner FROM PropertyRecord GROUP BY tenantId").all() as any[];
const m2 = db.query("SELECT tenantId, COUNT(*) as total, SUM(CASE WHEN customerName IS NOT NULL AND customerName != '' THEN 1 ELSE 0 END) as withCustomer FROM RequestRecord GROUP BY tenantId").all() as any[];

const evidence = {
  directive: "DIR-TOKEN-EXTRACT-001 (۱۴۰۵/۰۹/۲۵) — «اطلاعات مالک در فهرست آگهی و اطلاعات درخواست در فهرست درخواست تمام دپارتمانها استخراج و در فهرست‌ها ثبت گردد»",
  collectedAt: now.toISOString(),
  liveRunAt: "2026-12-16T07:17-07:32Z (موتور ارتقایافته — scripts/run-discovery.ts + azm-trace-run.ts)",
  vault: vaultRows.map((r) => ({
    department: r.department,
    via: r.via,
    obtainedAt: new Date(r.obtainedAt).toISOString(),
    expiresAt: new Date(r.expiresAt).toISOString(),
    horizonDays: Math.round((r.expiresAt - now.getTime()) / 86400000),
  })),
  discovery: discoveries.map((d) => {
    const j = JSON.parse(d.detailJson ?? "{}");
    return {
      department: d.jobId.replace("dept-disc-", ""),
      state: j.stats?.state ?? null,
      detail: j.stats?.detail ?? null,
      ownerPatched: j.stats?.ownerPatched ?? 0,
      requestWritten: j.stats?.requestWritten ?? 0,
      durationMs: j.stats?.durationMs ?? 0,
      updatedAt: new Date(d.updatedAt).toISOString(),
    };
  }),
  m1OwnerCoverage: m1.map((r) => ({ tenantId: r.tenantId, total: r.total, withOwner: r.withOwner })),
  m2CustomerCoverage: m2.map((r) => ({ tenantId: r.tenantId, total: r.total, withCustomer: r.withCustomer })),
  honestStates: {
    azarmelk: "subscription_required — احراز معتبر (زنجیرهٔ تمدید تا ~۳۰ روز) اما دادهٔ پلتفرم jahatCRM پشت دیوار اشتراک (HTTP 402 TENANT_SUSPENDED)؛ پیام بومی: «اشتراک به پایان رسیده است؛ برای ادامه، اشتراک را تمدید کنید»",
    kalanshahr: "auth_required — توکن حساب مشتریِ سایت عمومی (سطح دسترسی رجیستری مالک/درخواست را ندارد) و سشن سمت سرور منقضی شده؛ اقدام: اتصال مجدد با «موبایل + کد پیامکی» از بخش «توکن سامانه‌ها» (این بار با capture refreshToken — زنجیرهٔ خودتمدیدشونده)",
    royalmelk: "auth_required — همان کلانشهر",
    tabriz: "پوشش کامل از پیش موجود — M1: ۲۹٬۱۲۷/۲۹٬۷۸۱ با مالک · M2: ۲۶٬۴۹۹/۲۶٬۶۱۶ با متقاضی (زنجیرهٔ ARM؛ اتصال مجدد ARM/PM از «توکن سامانه‌ها» برای چرخهٔ تازه)",
  },
  rootCausesFixed: [
    "پاک‌سازی مخرب خزانه با حدس هیوریستی مرورگر (شاهد: سشن معتبرِ کلانشهر تا ۲۰۲۶-۱۲-۱۹ حذف شده بود — بازیابی از فریم‌های قدیمی DB و رفع قانون)",
    "نبود مسیر مستقیم REST با توکن خزانه (کشف فقط از مرورگر می‌گذشت — کند/شکننده)",
    "نبود زنجیرهٔ تمدید refreshToken (نقص جریان ورود قبلی: سشن‌ها بعد از ~۱۵ دقیقه بی‌بازگشت می‌مردند)",
    "خاستگاه پلتفرم نادیده گرفته می‌شد (سشن app.jahatcrm.ir روی api.azarmelk.com تمدید/پروب می‌شد → ۴۰۰/۴۰۱ + گیرِ مرورگر ~۶ دقیقه؛ اکنون همان‌جا که سشن ساخته شده)",
    "۴۰۲ (دیوار اشتراک) به‌عنوان خطای احراز مبهم دیده می‌شد؛ اکنون state صادقانهٔ اختصاصی subscription_required با پیام بومی",
  ],
};

mkdirSync("/home/z/my-project/download/DIR-TOKEN-EXTRACT-001", { recursive: true });
writeFileSync("/home/z/my-project/download/DIR-TOKEN-EXTRACT-001/live-extraction-state.json", JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ vault: evidence.vault, discovery: evidence.discovery.map((d) => ({ department: d.department, state: d.state })), m1: evidence.m1OwnerCoverage, m2: evidence.m2CustomerCoverage }, null, 2));
db.close();
