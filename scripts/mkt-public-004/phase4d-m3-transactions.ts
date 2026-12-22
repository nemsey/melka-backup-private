/**
 * DIR-MKT-PUBLIC-004 — فاز ۴د: تبدیل نامزدهای «فروخته‌شده» به رکورد M3 معاملات
 * ---------------------------------------------------------------------------
 * کشف فاز ۴ج: وضعیت ۴ سایت عمومی ملکتون = «این ملک فروخته شده است — معاملهٔ
 * این آگهی انجام شده» (شاهد خام: status4-detail.html @143495). این یعنی سایت
 * عمومی خودش انجام معامله را تأیید می‌کند — منبع عمومی مشروع برای M3.
 *
 * قانون ۱۶ (صداقت): چیزی که نمی‌دانیم ثبت نمی‌کنیم —
 *   · contractDate = زمان مشاهدهٔ وضعیت «فروخته‌شده» (ستون NOT NULL است؛
 *     معناشناسی در rawSourceVersion صریح مستند می‌شود: تاریخ مشاهده نه تاریخ معامله)
 *   · rawDate = تاریخ ثبت آگهی در سایت (مفهوم صادقانه — نه تاریخ معامله)
 *   · خریدار = null (سایت نمی‌گوید)
 *   · منبع = وضعیت عمومی سایت (sourceRunId=mkt-public-004)
 * ازدواج‌پذیر: هر بار اجرا فقط نامزدهای جدید را می‌سازد (id پایدار).
 */
import { PrismaClient } from "@prisma/client";
import { readFileSync, existsSync, appendFileSync } from "fs";

const db = new PrismaClient();
const OUT = "/home/z/my-project/download/mkt-public-004";
const CAND = `${OUT}/m3-candidates.jsonl`;
const RAW = `${OUT}/listings-raw.jsonl`;
const DONE = `${OUT}/m3-upserted.jsonl`;

async function main() {
  if (!existsSync(CAND)) { console.log("پروندهٔ نامزدها نیست — چیزی برای انجام"); return; }
  const candidates: Array<{ code: string; siteId: number; status: number; title: string; filer: string | null; seenAt: string; page: number }> =
    readFileSync(CAND, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));

  // شاخص دادهٔ خام آگهی برای قیمت/تاریخ ثبت (از شاهد listings-raw)
  const rawByCode = new Map<string, Record<string, unknown>>();
  if (existsSync(RAW)) {
    for (const line of readFileSync(RAW, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        const j = JSON.parse(line) as { row: Record<string, unknown> };
        const code = String(j.row.code ?? "");
        if (code) rawByCode.set(code, j.row);
      } catch { /* ناقص */ }
    }
  }

  const upserted = new Set<string>();
  if (existsSync(DONE)) {
    for (const line of readFileSync(DONE, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try { upserted.add(JSON.parse(line).code); } catch { /* */ }
    }
  }

  console.log(`نامزدها: ${candidates.length} · از قبل ثبت‌شده: ${upserted.size}`);
  let created = 0, skipped = 0;
  for (const cand of candidates) {
    if (!cand.code || upserted.has(cand.code)) { skipped++; continue; }
    const raw = rawByCode.get(cand.code) ?? {};
    const siteCreatedAt = typeof raw.created_at === "string" ? raw.created_at : null;
    const price = ((raw.price as Record<string, unknown> | undefined)?.price) as number | undefined;
    const id = `mkt-pub004-tx-${cand.code}`;
    try {
      await db.transactionRecord.create({
        data: {
          id,
          contractDate: new Date(cand.seenAt), // زمان مشاهدهٔ وضعیت فروخته‌شده (NOT NULL) — نه تاریخ واقعی معامله
          propertyCode: `MKT-${cand.code}`,
          rawDate: siteCreatedAt, // تاریخ ثبت آگهی در سایت (مفهوم صادقانه — نه تاریخ معامله)
          ownerCode: cand.filer, // کارشناس ثبت‌کنندهٔ آگهی
          rawSourceVersion: "melketun-public-site-004-status4-sold", // «این ملک فروخته شده است»
          normalizationVersion: "mkt-public-004-v1",
          tenantId: "melketun",
          sourceRunId: "mkt-public-004",
          syncedAt: new Date(),
        },
      } as never);
      created++;
      appendFileSync(DONE, JSON.stringify({ code: cand.code, id, price: price ?? null, siteCreatedAt, title: cand.title, filer: cand.filer }) + "\n");
      upserted.add(cand.code);
    } catch (e) {
      const msg = String(e).slice(0, 200);
      console.error(`خطا ${cand.code}: ${msg}`);
    }
  }

  console.log(`M3 تازه: ${created} · رد (از قبل): ${skipped} · کل ثبت‌شده: ${upserted.size}`);
  try {
    await (db as unknown as { auditLog: { create: (x: unknown) => Promise<unknown> } }).auditLog.create({
      data: {
        action: "DIR_MKT_PUBLIC_004_M3_UPSERT",
        actor: "glm:dir-mkt-public-004",
        detail: JSON.stringify({ created, skipped, total: upserted.size, source: "public-site status=4 «فروخته شده»" }),
        tenantId: "melketun",
      },
    });
  } catch { /* بهترین-تلاش */ }
  await db.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
