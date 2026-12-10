/**
 * Worker استخراج زندهٔ درخواست‌های دپارتمان‌های سه‌گانه — DIR-M2-REQ-EXTRACT-001
 * (رابعاً · «شاهکار هوش مصنوعی» · دستور مالک «تغییرات کاشی‌ها/گام دوم»)
 * ---------------------------------------------------------------------------
 * قانون ۹ (صفر-قطعی): این Worker فرآیند مستقل از سرور ملکاست:
 *   · اعتبارنامه‌ها از خزانهٔ DepartmentCredential (AES-256-GCM) → پشتیبان env (MELK_DEPT_*).
 *   · آذرملک (v1): GET /api/v1/admin/estate/getRequestList با هدر authorization خام
 *     (مسیر موجود — شاهد زندهٔ ۴۰۰-authorization بدون هدر).
 *   · کلانشهر/رویال‌ملک (v2): ورود JWT → کشف زندهٔ مسیر رجیستری درخواست‌ها؛
 *     یافت نشد = گزارش صادقانهٔ endpoint_not_found (قانون ۱۶).
 *   · ستون متقاضی (نام + شماره تماس) در RequestRecord نوشته می‌شود
 *     (customerName/customerMobile — source = کلید دپارتمان).
 *   · شواهد: download/DIR-M2-REQ-EXTRACT-001/ (request-extraction-run.json + requesters-extracted.md).
 *
 * اجرا: bun run scripts/run-department-request-extraction.ts [--department all|kalanshahr|royalmelk|azarmelk] [--max-pages N]
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  runAllDepartmentsRequestExtraction,
  runDepartmentRequestExtraction,
  readRequesterCoverage,
  type RequestExtractionStage,
} from "@/lib/integrations/jahat/request-extractor";

const ROOT = "/home/z/my-project";
const OUT_DIR = join(ROOT, "download", "DIR-M2-REQ-EXTRACT-001");
const db = new PrismaClient({ datasources: { db: { url: "file:" + join(ROOT, "db", "custom.db") } } });

/** پارامترهای خط فرمان: --department <key> · --max-pages <n> */
function parseArgs(): { department: string; maxPages?: number } {
  const argv = process.argv.slice(2);
  let department = "all";
  let maxPages: number | undefined;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--department" && argv[i + 1]) department = argv[i + 1];
    if (argv[i] === "--max-pages" && argv[i + 1]) {
      const n = Number.parseInt(argv[i + 1], 10);
      if (Number.isFinite(n) && n > 0) maxPages = n;
    }
  }
  return { department, maxPages };
}

function line(title: string, value: string): void {
  console.log(`  ${title.padEnd(34, " ")} ${value}`);
}

async function main(): Promise<void> {
  const { department, maxPages } = parseArgs();
  console.log("── DIR-M2-REQ-EXTRACT-001 Worker کشف زندهٔ درخواست‌های دپارتمان‌های سه‌گانه (شاهکار) ──");
  console.log(`دپارتمان: ${department} · شروع: ${new Date().toISOString()}`);
  console.log("منبع اعتبارنامه: خزانهٔ DepartmentCredential (AES-256-GCM) → پشتیبان env (MELK_DEPT_*)");

  const stages: RequestExtractionStage[] =
    department === "all"
      ? await runAllDepartmentsRequestExtraction(db, { maxPages })
      : [await runDepartmentRequestExtraction(db, department, { maxPages })];

  // شواهد زنده (قانون ۱۶) — گزارش JSON + فهرست متقاضیان مارک‌داون
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(
    join(OUT_DIR, "request-extraction-run.json"),
    JSON.stringify({ directive: "DIR-M2-REQ-EXTRACT-001 (رابعاً · شاهکار هوش مصنوعی)", ranAt: new Date().toISOString(), department, stages }, null, 2),
    "utf8",
  );
  const md: string[] = [
    "# کشف زندهٔ درخواست‌های دپارتمان‌های سه‌گانه — ستون متقاضی (نام + شماره تماس)",
    "",
    `> اجرا: ${new Date().toISOString()} · رجیستری: \`src/lib/integrations/jahat/request-extractor.ts\``,
    "",
  ];
  for (const s of stages) {
    md.push(`## ${s.departmentFa} (${s.department} · ${s.dialect})`);
    md.push("");
    md.push(`- اجرای زنده: ${s.ran ? "بله" : "خیر"}${s.reason ? ` — دلیل: ${s.reason}` : ""}`);
    md.push(`- مسیر رجیستری کشف‌شده: ${s.discoveredPath ?? "—"}`);
    md.push(`- درخواست در منبع: ${s.requestsAtSource} · دارای ستون متقاضی: ${s.requestsWithRequester} · متقاضیان متمایز: ${s.distinctRequesters}`);
    md.push(`- رکورد نوشته‌شده: ${s.recordsCreated} جدید · ${s.recordsUpdated} بروزرسانی · ${s.recordsUnchanged} بدون تغییر`);
    if (s.errors.length > 0) md.push(`- خطاها: ${s.errors.length}`);
    if (s.requesters.length > 0) {
      md.push("");
      md.push("| کد درخواست | متقاضی | موبایل | کارشناس ثبت‌کننده |");
      md.push("|---|---|---|---|");
      for (const r of s.requesters.slice(0, 200)) {
        md.push(`| ${r.requestCode} | ${r.requesterName ?? "—"} | ${r.requesterMobile ?? "—"} | ${r.actorName ?? "—"} |`);
      }
    }
    md.push("");
  }
  writeFileSync(join(OUT_DIR, "requesters-extracted.md"), md.join("\n"), "utf8");

  console.log("");
  for (const s of stages) {
    console.log(`── ${s.departmentFa} (${s.dialect}) ──────────────────────`);
    line("اجرای زنده", s.ran ? "بله" : `خیر — ${s.reason ?? "—"}`);
    line("منبع اعتبارنامه", s.credentialSource ?? "—");
    line("مسیر رجیستری", s.discoveredPath ?? (s.reason === "auth_required" || s.reason === "auth_failed" ? "— (پیش از کشف، احراز لازم است)" : "کشف نشد (endpoint_not_found)"));
    line("درخواست در منبع", String(s.requestsAtSource));
    line("دارای ستون متقاضی", `${s.requestsWithRequester} · متمایز: ${s.distinctRequesters}`);
    line("رکورد نوشته‌شده", `${s.recordsCreated} جدید · ${s.recordsUpdated} بروزرسانی · ${s.recordsUnchanged} بی‌تغییر`);
    line("صفحات پیموده‌شده", `${s.pagesCrawled} از ${s.totalPages}`);
    line("مدت", `${Math.round(s.durationMs / 100) / 10} ثانیه`);
    if (s.errors.length > 0) line("خطاها", s.errors.join(" · ").slice(0, 160));
    console.log("");
  }

  // پوشش زندهٔ متقاضی/مناطق از ستون‌های واقعی رکورد (قانون ۱۶)
  const coverage = await readRequesterCoverage(db);
  console.log("── پوشش ستون متقاضی و مناطق (از ستون‌های واقعی رکورد) ──");
  for (const c of coverage) {
    line(`${c.fa}`, `${c.total} درخواست · متقاضی کامل ${c.requesterComplete} · مناطق ${c.areasComplete}`);
  }
  console.log("");
  console.log(`شواهد: ${OUT_DIR}/request-extraction-run.json · requesters-extracted.md`);
  await db.$disconnect();
}

main()
  .then(() => process.exit(0))
  .catch(async (err) => {
    console.error("[DIR-M2-REQ-EXTRACT-001] خطای Worker:", err);
    await db.$disconnect().catch(() => undefined);
    process.exit(1);
  });
