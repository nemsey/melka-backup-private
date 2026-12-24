#!/usr/bin/env bun
/**
 * DIR-DEEP-DISCOVERY-001 · فاز ۲ — سینک رسمی RLM (M2 از استخر pending)
 * تأیید زندهٔ کامل بودن استخر ۸۵تایی با موتور رسمی خود اپ (قانون ۲۰).
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const { runJahatOwnerDiscovery, clearJahatSession } = await import("../../src/lib/integrations/jahat/owner-discovery");
  const before = await db.requestRecord.count({ where: { tenantId: "royalmelk" } } as never);
  console.log("RLM M2 قبل:", before);
  clearJahatSession("royalmelk");
  const s = await runJahatOwnerDiscovery(db, "royalmelk", { source: "manual" });
  console.log(`state=${s.state} · endpoint=${s.endpoint ?? "—"} · ${s.durationMs}ms`);
  if (s.detail) console.log("detail:", s.detail.slice(0, 250));
  const after = await db.requestRecord.count({ where: { tenantId: "royalmelk" } } as never);
  const withName = await db.requestRecord.count({ where: { tenantId: "royalmelk", customerName: { not: null } } } as never);
  const withMobile = await db.requestRecord.count({ where: { tenantId: "royalmelk", customerMobile: { not: null } } } as never);
  console.log(`RLM M2 بعد: ${after} (نام‌دار=${withName} · موبایل‌دار=${withMobile})`);
  await db.auditLog.create({
    data: {
      action: "RLM_DEEP_DISCOVERY", actor: "GLM",
      detail: `runJahatOwnerDiscovery:royalmelk:${s.state}:${after}:0 — M2 ${before}→${after} · نام=${withName} · موبایل=${withMobile} · endpoint=${s.endpoint ?? "—"}`,
      createdAt: new Date(),
    },
  } as never);
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
