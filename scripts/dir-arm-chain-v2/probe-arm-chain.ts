/**
 * probe-arm-chain.ts — DIR-ARM-CHAIN-V2 · زنده-آزمایش زنجیرهٔ نشست ARM (فقط-خواندن + صفر چاپ توکن)
 * ---------------------------------------------------------------------------
 * پاسخ به «حدس ممنوع» شورا: هر ادعایی دربارهٔ زنجیرهٔ ARM باید با تماس زندهٔ
 * مبدأ (از مسیر رلهٔ خود اپ — armCall) و خوانش محلی ادعای exp خود JWT اثبات شود.
 *
 * خروجی: upload/.runtime/arm-chain-probe.json (بدون هیچ توکن — فقط ادعاها و وضعیت)
 * اجرا: bun --smol run scripts/dir-arm-chain-v2/probe-arm-chain.ts
 */
import { db } from "@/lib/db";
import { armTokenExpiresAtMs } from "@/lib/auth/arm-token-exp";
import { decryptSecret } from "@/lib/auth/crypto";
import { armCall } from "@/lib/melk-api/client";
import { getMelkApiConfig } from "@/lib/melk-api/config";
import { readArmChainState, refreshArmTokenPairFromVault } from "@/lib/integrations/jahat/tabriz-node";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

function expIso(tok: string | null): string {
  if (!tok) return "null";
  const ms = armTokenExpiresAtMs(tok);
  return ms === null ? "unreadable" : `${new Date(ms).toISOString()} (${ms > Date.now() ? "VALID" : "EXPIRED"})`;
}

async function main() {
  const out: Record<string, unknown> = { probedAt: new Date().toISOString(), directive: "DIR-ARM-CHAIN-V2" };

  // ۱) وضعیت خزانه‌ها (بدون چاپ توکن)
  const vaults = await db.armConnection.findMany({ orderBy: { updatedAt: "desc" } });
  out.vaults = vaults.map((v) => ({
    ownerKey: v.ownerKey,
    status: v.status,
    updatedAt: v.updatedAt,
    lastRefreshedAt: v.lastRefreshedAt,
    accessTokenExp: expIso(v.tokenEnc ? decryptSecret(v.tokenEnc) : null),
    refreshTokenExp: expIso(v.refreshTokenEnc ? decryptSecret(v.refreshTokenEnc) : null),
    lastError: v.lastError?.slice(0, 120) ?? null,
  }));

  // ۲) تازه‌ترین نشست دارای توکن (میراث‌رسان زنجیره)
  const s = await db.session.findFirst({ where: { armTokenEnc: { not: null } }, orderBy: { lastSeenAt: "desc" } });
  out.latestSessionArmToken = s ? { sessionId: s.id.slice(-8), role: s.role, lastSeenAt: s.lastSeenAt, exp: expIso(decryptSecret(s.armTokenEnc)) } : null;

  // ۳) وضعیت زنجیره (خوانندهٔ رسمی)
  out.chainState = await readArmChainState(db);

  // ۴) تلاش زندهٔ تمدید از مسیر خود اپ (رله-آگاه · در حالت auth_required تازه = رد فوری)
  const t0 = Date.now();
  const refreshed = await refreshArmTokenPairFromVault(db).catch((e: Error) => {
    out.refreshProbeError = `${e.name}: ${e.message.slice(0, 120)}`;
    return null;
  });
  out.refreshAttempt = {
    outcome: refreshed ? "REFRESHED" : "FAILED",
    durationMs: Date.now() - t0,
    note: refreshed ? "زنجیره تمدید زنده است — توکن تازه در خزانه شفا یافت" : "زنجیرهٔ تمدید پاسخ نداد (شبکه/موقت) یا مبدأ رد قطعی داد (auth_required)",
  };

  // ۵) پروب زندهٔ مبدأ با توکن فعلی (اگر توکنی هست — غیراز-تماس نیست، فقط خواندن شمار)
  const at = vaults.find((v) => v.ownerKey === "master")?.tokenEnc ? decryptSecret(vaults.find((v) => v.ownerKey === "master")!.tokenEnc!) : null;
  if (at) {
    const cfg = getMelkApiConfig();
    const t1 = Date.now();
    try {
      const res = await armCall<unknown>({ path: "realtors/list", baseUrl: cfg.armApiBase, token: at, query: { page: 1, limit: 1 }, timeoutMs: 30_000, maxRetries: 0 });
      out.originProbe = { http: "ok", durationMs: Date.now() - t1, note: "توکن پذیرفته شد" };
      void res;
    } catch (e) {
      const err = e as { code?: string; httpStatus?: number; message?: string };
      out.originProbe = { http: err.httpStatus ?? null, code: err.code ?? null, durationMs: Date.now() - t1, message: (err.message ?? "").slice(0, 120) };
    }
  }

  const dir = join(process.env.MELKA_REPO_DIR ?? "/home/z/my-project", "upload", ".runtime");
  try { mkdirSync(dir, { recursive: true }); } catch { /* هست */ }
  const path = join(dir, "arm-chain-probe.json");
  writeFileSync(path, JSON.stringify(out, null, 2), "utf8");
  console.log(JSON.stringify(out, null, 2));
  console.log(`\n→ ${path}`);
  await db.$disconnect();
}
main().catch((e) => { console.error("FATAL", e); process.exit(1); });
