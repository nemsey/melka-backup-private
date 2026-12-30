// dir-ksh-deep-run.ts — اجرای زندهٔ متقاضی‌یاب عمیق KSH روی DB تولیدی (چرخه‌های پیوسته)
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();

async function coverage() {
  const total = await db.requestRecord.count({ where: { tenantId: "kalanshahr" } });
  const mobile = await db.requestRecord.count({ where: { tenantId: "kalanshahr", customerMobile: { not: null } } });
  return { total, mobile, pct: total === 0 ? 0 : ((100 * mobile) / total).toFixed(1) };
}

async function main() {
  const before = await coverage();
  console.log(`[پوشش پیش از اجرا] کل=${before.total} · موبایل=${before.mobile} (${before.pct}%)`);

  const { runGoldenApplicantDeepResolve } = await import("../src/lib/integrations/jahat/applicant-deep-resolve");
  const { refreshVaultSessionTokens } = await import("../src/lib/integrations/jahat/owner-discovery");

  // سشن خزانه باید زنده باشد (pre-flight — همان الگوی goldenGet)
  const rotated = await refreshVaultSessionTokens(db as never, "kalanshahr").catch((e: unknown) => {
    console.log(`چرخش سشن ناموفق: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
    return null;
  });
  if (!rotated?.accessToken) { console.log("سشن KSH در دسترس نیست — توقف"); process.exit(1); }
  console.log("[سشن] توکن زنده ✓");

  const cycles = Number(process.argv[2] ?? "1");
  for (let i = 1; i <= cycles; i++) {
    const r = await runGoldenApplicantDeepResolve(db as never, "kalanshahr", {
      source: "manual",
      budgetMs: 6 * 60 * 1000,
    });
    console.log(`[چرخه ${i}] ran=${r.ran} state=${r.state}`);
    if (!r.ran) { console.log(`  detail: ${r.detail}`); break; }
    console.log(`  queue=${r.queue} walked=${r.walked} · مستقیم=${r.directMobile} پیوند=${r.ownerJoined} نام=${r.nameFilled} · مبهم=${r.ambiguous} سوگیری=${r.biasSkipped} گارد=${r.expertGuard} بی‌شاهد=${r.unresolved} · ${Math.round(r.durationMs / 1000)}s`);
    if (r.state !== "ok") break;
    const cov = await coverage();
    console.log(`  [پوشش] کل=${cov.total} · موبایل=${cov.mobile} (${cov.pct}%)`);
    if (r.queue === 0) break;
  }
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
