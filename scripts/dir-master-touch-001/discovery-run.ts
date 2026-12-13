/**
 * DIR-MASTER-TOUCH — اجرای زندهٔ موتور discovery (شاهد صادقانه — قانون ۱۶)
 * هر سه دپارتمان: کلانشهر · رویال‌ملک · آذرملک با موتور «Playwright Everywhere».
 * خروجی: download/DIR-MASTER-TOUCH-001/discovery-run.json
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const out: Record<string, unknown> = {
  ranAt: new Date().toISOString(),
  directive: "DIR-MASTER-TOUCH (رابعاً — Playwright Everywhere)",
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
  };
} catch (err) {
  out.error = err instanceof Error ? err.message : String(err);
} finally {
  await db.$disconnect?.();
}

mkdirSync("/home/z/my-project/download/DIR-MASTER-TOUCH-001", { recursive: true });
writeFileSync("/home/z/my-project/download/DIR-MASTER-TOUCH-001/discovery-run.json", JSON.stringify(out, null, 2), "utf-8");
console.log(JSON.stringify(out, null, 2));
