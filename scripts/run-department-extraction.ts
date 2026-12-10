/**
 * Worker استخراج اطلاعات مالک دپارتمان‌های سه‌گانه — PN-084 (DIR-OWNER-EXTRACTION-SUPREME · «دستور ۴»)
 * ---------------------------------------------------------------------------
 * حکم شورا (۱۴۰۵/۰۹/۲۳): «بدون توقف: پس از پیاده‌سازی کد، اسکریپت
 * bun run scripts/run-department-extraction.ts را اجرا کنید» + قانون ۹:
 * «این فرآیند استخراج نباید باعث کندی یا قطعی سرور اصلی (ملکا) شود —
 * آن را در Worker جداگانه (Background Job) اجرا کنید».
 *
 * این Worker فرآیند مستقل از سرور ملکاست (قانون ۹) و:
 *   · اعتبارنامه‌ها را از خزانهٔ DepartmentCredential (AES-256-GCM — دستور ۱)
 *     می‌خواند؛ پشتیبان env (MELK_DEPT_*).
 *   · کلانشهر/رویال‌ملک: POST /api/v1/user/login → JWT Bearer →
 *     GET /api/v1/user/owner/getList (صفحه‌بندی + تأخیر انسانی ۱-۳ ثانیه — قانون ۱۳).
 *   · آذرملک: GET /api/v1/admin/owner/getList با هدر authorization خام.
 *   · نگاشت و ذخیره: rawOwnerName + ownerMobile + fieldChanges
 *     (kind=owner_sync_from_department · confidence=1.0 — قانون ۴/۱۶).
 *   · شواهد زنده: download/PN-084-OWNER-EXTRACTION-SUPREME/extraction-run.json
 *     + owners-extracted.md (نام · موبایل · دپارتمان هر مالک).
 *
 * اجرا: bun run scripts/run-department-extraction.ts [--department all|kalanshahr|royalmelk|azarmelk] [--max-pages N]
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  runAllDepartmentsOwnerExtraction,
  runDepartmentOwnerExtraction,
  type OwnerExtractionStage,
} from "@/lib/integrations/jahat/owner-extractor";
import { readOwnerCoverage } from "@/lib/integrations/jahat/owner-registry";

const ROOT = "/home/z/my-project";
const OUT_DIR = join(ROOT, "download", "PN-084-OWNER-EXTRACTION-SUPREME");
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
  console.log("── PN-084 Worker استخراج اطلاعات مالک (دپارتمان‌های سه‌گانه) ──");
  console.log(`دپارتمان: ${department} · شروع: ${new Date().toISOString()}`);
  console.log("منبع اعتبارنامه: خزانهٔ DepartmentCredential (AES-256-GCM) → پشتیبان env (MELK_DEPT_*)");
  console.log("");

  const stages: OwnerExtractionStage[] =
    department === "all"
      ? await runAllDepartmentsOwnerExtraction(db, { maxPages })
      : [await runDepartmentOwnerExtraction(db, department, { maxPages })];

  // ── گزارش کنسولی صادقانه (قانون ۱۶) ──
  for (const s of stages) {
    console.log(`◆ ${s.departmentFa} (${s.dialect}) — ${s.ran ? "اجرا شد" : `اجرای زنده انجام نشد (${s.reason ?? "-"})`}`);
    line("منبع اعتبارنامه:", s.credentialSource ?? "—");
    line("مود ورود:", s.loginMode ?? "—");
    if (s.loginError) line("خطای احراز:", s.loginError);
    line("هشدار احراز (قانون ۱۸):", s.authWarning ? "بله — مالک اعتبارنامه را دوباره وارد کند" : "خیر");
    line("صفحات رجیستری پیموده:", String(s.pagesCrawled));
    line("مالکان در منبع:", String(s.ownersAtSource));
    line("مالکانِ دارای موبایل:", String(s.ownersWithMobile));
    line("مالکان متمایز (موبایل یکتا):", String(s.distinctOwners));
    line("آگهی منطبق کاتالوگ:", String(s.estatesMatched));
    line("رکوردهای به‌روزرسانی‌شده:", String(s.recordsUpdated));
    line("موبایل مالک تازه‌پرشده:", String(s.recordsNewlyFilled));
    line("بی‌تغییر:", String(s.recordsUnchanged));
    line("مدت (ثانیه):", String(Math.round(s.durationMs / 100) / 10));
    console.log("");
  }

  // ── پوشش زنده پس از اجرا (از ستون‌های واقعی رکورد) ──
  const coverage = await readOwnerCoverage(db);
  console.log("── پوشش «اطلاعات مالک» از ستون‌های واقعی رکورد (پس از Worker) ──");
  for (const c of coverage) {
    const pct = c.total > 0 ? Math.round((c.ownerComplete / c.total) * 100) : 0;
    console.log(`  ${c.fa}: ${c.ownerComplete} از ${c.total} (نام+موبایل) — ${pct}٪`);
  }
  console.log("");

  // ── شواهد روی دیسک: JSON کامل + فهرست مالکین Markdown ──
  mkdirSync(OUT_DIR, { recursive: true });
  const evidence = {
    directive: "DIR-OWNER-EXTRACTION-SUPREME (PN-084)",
    ranAt: new Date().toISOString(),
    department,
    stages,
    coverageAfter: coverage,
  };
  writeFileSync(join(OUT_DIR, "extraction-run.json"), JSON.stringify(evidence, null, 2), "utf8");

  const allOwners = stages.flatMap((s) => s.owners);
  const md: string[] = [];
  md.push("# فهرست مالکین استخراج‌شده (PN-084 — Worker استخراج)");
  md.push("");
  md.push(`زمان اجرا: ${new Date().toISOString()} · دپارتمان: ${department}`);
  md.push("");
  if (allOwners.length === 0) {
    md.push("**هیچ مالکی استخراج نشد** — اجرای زنده نیازمند اعتبارنامهٔ معتبر هر دپارتمان است (خزانه/env).");
    md.push("");
    md.push("وضعیت صادقانهٔ هر دپارتمان در `extraction-run.json` (قسمت `stages[].reason`) ثبت شده است:");
    for (const s of stages) {
      md.push(`- **${s.departmentFa}**: ${s.ran ? `اجرا شد — ${s.distinctOwners} مالک متمایز` : `اجرا نشد (${s.reason}) — ${s.loginError ?? ""}`}`);
    }
  } else {
    md.push(`| # | دپارتمان | نام مالک | موبایل مالک | آگهی‌های منطبق |`);
    md.push("|---|---|---|---|---|");
    allOwners.forEach((o, i) => {
      md.push(`| ${i + 1} | ${o.departmentFa} | ${o.ownerName ?? "—"} | ${o.ownerMobile} | ${o.propertyCodes.length > 0 ? o.propertyCodes.join(" · ") : "—"} |`);
    });
  }
  writeFileSync(join(OUT_DIR, "owners-extracted.md"), md.join("\n") + "\n", "utf8");
  console.log(`شواهد نوشته شد: ${join(OUT_DIR, "extraction-run.json")}`);
  console.log(`شواهد نوشته شد: ${join(OUT_DIR, "owners-extracted.md")}`);

  await db.$disconnect();
}

main().catch((err) => {
  console.error("خطای Worker استخراج:", err);
  process.exit(1);
});
