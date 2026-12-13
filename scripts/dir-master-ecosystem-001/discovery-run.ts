/**
 * DIR-MASTER-ECOSYSTEM-ORCHESTRATOR — اجرای زندهٔ discovery روی رجیستری واقعی
 * (شاهد صادقانه — قانون ۱۶): هر سه دپارتمان با معماری تازهٔ «تزریق سشن مادر»؛
 * بی‌اعتبارنامه و بی‌سشن مادر = auth_requiredِ دقیق با پیام خزانه سشن مادر.
 * خروجی: download/DIR-MASTER-ECOSYSTEM-ORCHESTRATOR-001/discovery-run.json
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const out: Record<string, unknown> = {
  ranAt: new Date().toISOString(),
  directive: "DIR-MASTER-ECOSYSTEM-ORCHESTRATOR (ثانیاً — ارکستراتور سشن حاکمیتی)",
  note: "اجرای زنده روی رجیستری واقعی (kalanshahr.com · royalmelk.com · azarmelk.com) — بی‌اعتبارنامه env و خزانه سشن تهی",
};

try {
  const { runJahatDiscoveryAll } = await import("/home/z/my-project/src/lib/integrations/jahat/owner-discovery.ts");
  const stages = await runJahatDiscoveryAll(db, { source: "manual" });
  out.stages = stages.map((s: Record<string, unknown>) => ({
    department: s.department,
    state: s.state,
    detail: s.detail,
    ownerPatched: s.ownerPatched,
    requestWritten: s.requestWritten,
    durationMs: s.durationMs,
  }));
  out.summary = {
    departments: stages.length,
    states: stages.map((s: Record<string, unknown>) => `${s.department}=${s.state}`).join(" · "),
    architecture: "vault-first (تزریق سشن مادر → توکن env → REST → بوت‌استرپ مرورگر)",
  };
} catch (err) {
  out.error = err instanceof Error ? err.message : String(err);
} finally {
  await db.$disconnect?.();
}

mkdirSync("/home/z/my-project/download/DIR-MASTER-ECOSYSTEM-ORCHESTRATOR-001", { recursive: true });
writeFileSync("/home/z/my-project/download/DIR-MASTER-ECOSYSTEM-ORCHESTRATOR-001/discovery-run.json", JSON.stringify(out, null, 2), "utf-8");
console.log(JSON.stringify(out, null, 2));
