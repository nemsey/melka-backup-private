#!/usr/bin/env bun
/**
 * DIR-DEEP-DISCOVERY-001 · فاز ۰ (P0 · گیت شروع) — تجهیز و تأیید ابزار
 * ---------------------------------------------------------------------------
 * چهار بررسی حکم:
 *   1. رلهٔ Termux فعال؟ (RelayDevice.lastSeenAt < ۲ دقیقه)
 *   2. خزانهٔ سشن — کدام دپارتمان‌ها سشن فعال دارند؟ (ASH = بررسی OTP)
 *   3. Playwright + Chromium در دسترس؟
 *   4. پرچم چارتر (council-charter) روی هر چهار دپارتمان فعال است؟
 * خروجی: download/DIR-DEEP-DISCOVERY-001/phase0-tool-status.json (شاهد زنده)
 * قانون ۲۰: هر بررسی در AuditLog با کد DEEP_DISCOVERY_PHASE0 ثبت می‌شود.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT = "download/DIR-DEEP-DISCOVERY-001/phase0-tool-status.json";

async function main() {
  const now = Date.now();

  /* ۱) رلهٔ Termux */
  const relayRows = await db.relayDevice.findMany({
    where: { revokedAt: null },
    orderBy: { lastSeenAt: "desc" },
    take: 5,
    select: { deviceId: true, label: true, lastSeenAt: true, servedCount: true, errorCount: true },
  });
  const freshest = relayRows.find((r) => r.lastSeenAt);
  const relayActive = freshest ? now - freshest.lastSeenAt!.getTime() < 2 * 60 * 1000 : false;

  /* ۲) خزانهٔ سشن */
  const sessions = await db.departmentSession.findMany({
    select: { department: true, via: true, obtainedAt: true, expiresAt: true },
  });
  const sessionView: Record<string, { via: string; obtainedAt: string; expiresAt: string; fresh: boolean }> = {};
  for (const s of sessions) sessionView[s.department] = {
    via: s.via,
    obtainedAt: s.obtainedAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
    fresh: s.expiresAt.getTime() > now,
  };
  const ashSession = sessions.find((s) => s.department === "ashyaneh") ?? null;

  /* ۳) Playwright + Chromium */
  let playwrightOk = false;
  let playwrightNote = "";
  try {
    const mod = await import("playwright");
    const b = await mod.chromium.launch({ headless: true, args: ["--no-sandbox"] });
    const p = await b.newPage();
    await p.setContent("<h1>ok</h1>");
    playwrightOk = (await p.title()) !== undefined;
    await b.close();
    playwrightNote = `chromium=${mod.chromium.name?.() ?? "chromium"} · page-roundtrip=ok`;
  } catch (e) {
    playwrightNote = e instanceof Error ? e.message.slice(0, 120) : String(e).slice(0, 120);
  }

  /* ۴) پرچم چارتر */
  const charterRows = await db.departmentRegistry.findMany({
    select: { code: true, authorizationStatus: true, shareholderSince: true, councilMemberSince: true },
  });
  const CHARTER = "owner_shareholder_council_member";
  const charterView: Record<string, boolean> = {};
  for (const r of charterRows) charterView[r.code] = r.authorizationStatus === CHARTER;

  const report = {
    directive: "DIR-DEEP-DISCOVERY-001",
    phase: "0 — تجهیز و تأیید ابزار (گیت شروع)",
    at: new Date().toISOString(),
    relay: {
      active: relayActive,
      freshestDevice: freshest
        ? { deviceId: freshest.deviceId, lastSeenAt: freshest.lastSeenAt!.toISOString(), ageSec: Math.round((now - freshest.lastSeenAt!.getTime()) / 1000), servedCount: freshest.servedCount }
        : null,
      note: relayActive
        ? "رلهٔ ترموکس زنده است (lastSeenAt < 2 دقیقه) — مسیر عبوری MKT در دسترس"
        : "رلهٔ ترموکس در ۲ دقیقهٔ اخیر دیده نشد — مسیر MKT-رله غیرفعال",
    },
    sessions: {
      view: sessionView,
      ksh: sessionView.kalanshahr?.fresh ?? false,
      rlm: sessionView.royalmelk?.fresh ?? false,
      mkt: sessionView.melketun?.fresh ?? false,
      ash: ashSession ? (ashSession.expiresAt.getTime() > now ? "active" : "expired") : "missing",
      ashOtpConnected: !!ashSession,
      ashBlocker: !ashSession
        ? "ASH_OTP_REQUIRED — سشن آشیانه در خزانه نیست؛ فاز پشت-login تا اتصال مالک بلاک است (بقیهٔ فازهای ASH عمومی اجرا می‌شود)"
        : null,
    },
    playwright: { ok: playwrightOk, note: playwrightNote },
    charter: { flags: charterView, allFour: ["KSH", "RLM", "ASH", "MKT"].every((c) => charterView[c]) },
  };

  await Bun.write(OUT, JSON.stringify(report, null, 2));

  /* قانون ۲۰ — AuditLog */
  await db.auditLog.create({
    data: {
      action: "DEEP_DISCOVERY_PHASE0",
      actor: "GLM",
      detail: `tools:relay=${relayActive ? "green" : "red"} · sessions=KSH:${report.sessions.ksh ? "✓" : "✗"}/RLM:${report.sessions.rlm ? "✓" : "✗"}/MKT:${report.sessions.mkt ? "✓" : "✗"}/ASH:${report.sessions.ash} · playwright=${playwrightOk ? "✓" : "✗"} · charter4=${report.charter.allFour ? "✓" : "✗"} · witness=${OUT}`,
      createdAt: new Date(),
    },
  } as never);

  console.log(JSON.stringify(report, null, 2));
  await db.$disconnect();
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
