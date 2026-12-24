#!/usr/bin/env bun
/**
 * DIR-COUNCIL-VERIFY-2026-12-25 · گام ۳-ج — ثبت واقعی «تاریخ ثبت» درخواست‌های کلانشهر (M2)
 * ---------------------------------------------------------------------------
 * ریشه: ۲ درخواست KSH از زنجیرهٔ notes با createdAt=زمانِ سینک (۱۴۰۵/۱۰/۱۴) ثبت شده
 * بودند؛ تاریخ واقعی ایجاد درخواست عین منبع در جزئیات خام clientEstateRequest/get
 * موجود است (phase234-request-details.raw.json → er.createdAt).
 * اجرا: bun --smol run scripts/dir-council-verify-2026-12-25/ksh-m2-registered-at.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT = "download/DIR-COUNCIL-VERIFY-2026-12-25/ksh-m2-registered-at.json";
const RAW = "download/DIR-KSH-RLM-AZM-MIRROR-001/phase234-request-details.raw.json";

async function main() {
  console.log("═══ گام ۳-ج — تاریخ واقعی درخواست‌های KSH (از جزئیات خام) ═══");
  const raw = JSON.parse(await Bun.file(RAW).text()) as Array<{ dept: string; requestCode: string; er?: { createdAt?: string } }>;
  const ksh = raw.filter((x) => x.dept === "kalanshahr" && x.er?.createdAt);
  console.log(`درخواست‌های KSH با تاریخ واقعی در جزئیات خام: ${ksh.length}`);

  let updated = 0;
  const samples: Array<{ code: string; from: string; to: string }> = [];
  for (const x of ksh) {
    const row = await db.requestRecord.findFirst({ where: { requestCode: x.requestCode } } as never) as { id: string; createdAt: Date } | null;
    if (!row) continue;
    const real = new Date(x.er!.createdAt!);
    if (Number.isNaN(real.getTime())) continue;
    const before = new Date(row.createdAt).toISOString().slice(0, 10);
    await db.requestRecord.update({ where: { id: row.id }, data: { createdAt: real, updatedAt: new Date() } as never });
    updated++;
    samples.push({ code: x.requestCode, from: before, to: real.toISOString().slice(0, 10) });
  }

  await db.auditLog.create({ data: {
    action: "KSH_M2_DATE_BACKFILL",
    actor: "GLM",
    detail: `DIR-COUNCIL-VERIFY-2026-12-25 گام ۳-ج — realCreatedAt from clientEstateRequest/get · updated=${updated}`,
    createdAt: new Date(),
  } } as never);

  await Bun.write(OUT, JSON.stringify({
    directive: "DIR-COUNCIL-VERIFY-2026-12-25",
    step: "گام ۳-ج — تاریخ ثبت واقعی درخواست‌های KSH (er.createdAt عین منبع)",
    at: new Date().toISOString(),
    updated,
    samples,
  }, null, 2));

  console.log(`نتیجه: updated=${updated}`);
  for (const s of samples) console.log(`  ${s.code}: ${s.from} → ${s.to}`);
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
