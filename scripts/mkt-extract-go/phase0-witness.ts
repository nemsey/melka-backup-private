/**
 * DIR-MKT-EXTRACT-GO-003 · فاز ۰ — ثبت شاهد صادقانهٔ گیت شروع (AuditLog + گزارش)
 * ---------------------------------------------------------------------------
 * واقعیت سنجیده‌شده (۲۰۲۶-۱۲-۲۰ ~۰۷:۲۰):
 *  · رلهٔ نسل Q فعال است: دستگاه poco-f3-c96178 · ضربان watchDog همین حالا ·
 *    کارهای mktCall ملکتون (login-store→302 · dashboard→200 · Potentials→200) سرو شده‌اند.
 *  · آخرین سینک MKT (manual · 06:34) موفق نبود: stats.state=auth_failed — پس
 *    «آخرین سینک موفق» وجود ندارد و چراغ (فاز ۱) صادقانه زرد خواهد بود.
 */
import { PrismaClient } from "@prisma/client";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const db = new PrismaClient();
const OUT_DIR = "/home/z/my-project/download/DIR-MKT-EXTRACT-GO-003";

async function main() {
  const now = new Date();
  const nowMs = now.getTime();

  // سیگنال‌های زنده برای شاهد
  const active = await db.relayDevice.findFirst({
    where: { revokedAt: null },
    orderBy: { lastHeartbeatAt: "desc" },
    select: { deviceId: true, lastHeartbeatAt: true, lastSeenAt: true, servedCount: true },
  });
  const beatAgeMs = active?.lastHeartbeatAt ? nowMs - active.lastHeartbeatAt.getTime() : null;
  const lastMktAppDone = await db.relayQueue.findFirst({
    where: { url: { contains: "melketun.app" }, status: "done" },
    orderBy: { completedAt: "desc" },
    select: { completedAt: true, url: true, responseStatus: true },
  });
  const mktSync = await db.syncJobState.findUnique({ where: { jobId: "dept-melketun" } });

  const relayActive = beatAgeMs !== null && beatAgeMs < 120_000;

  // شاهد AuditLog (زنجیرهٔ شواهد — قانون ۲۰)
  await db.auditLog.create({
    data: {
      action: "MKT_RELAY_GATE",
      actor: "glm:DIR-MKT-EXTRACT-GO-003/phase0",
      detail: JSON.stringify({
        at: now.toISOString(),
        relayActive,
        activeDevice: active?.deviceId ?? null,
        heartbeatAgeSec: beatAgeMs === null ? null : Math.round(beatAgeMs / 1000),
        melketunWhitelistProven: Boolean(lastMktAppDone),
        lastMktAppDone: lastMktAppDone ? { at: lastMktAppDone.completedAt?.toISOString(), url: lastMktAppDone.url, http: lastMktAppDone.responseStatus } : null,
        lastSyncState: mktSync?.status ?? null,
        lastSyncStatsState: (() => { try { return mktSync?.detailJson ? JSON.parse(mktSync.detailJson)?.stats?.state ?? null : null; } catch { return null; } })(),
        verdict: relayActive ? "READY(relay-Q)" : "RELAY_OFFLINE",
      }),
    },
  });

  // گزارش فاز ۰ در بستهٔ خروجی دستور
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(
    join(OUT_DIR, "phase0-gate.json"),
    JSON.stringify(
      {
        at: now.toISOString(),
        relayActive,
        activeDevice: { deviceId: active?.deviceId, heartbeatAgeSec: beatAgeMs === null ? null : Math.round(beatAgeMs / 1000) },
        melketunWhitelistProven: Boolean(lastMktAppDone),
        lastMktAppDone: lastMktAppDone ? { at: lastMktAppDone.completedAt?.toISOString(), url: lastMktAppDone.url, http: lastMktAppDone.responseStatus } : null,
        lastMktSync: mktSync
          ? {
              status: mktSync.status,
              updatedAt: mktSync.updatedAt.toISOString(),
              statsState: (() => { try { return mktSync.detailJson ? JSON.parse(mktSync.detailJson)?.stats?.state ?? null : null; } catch { return null; } })(),
            }
          : null,
      },
      null,
      2,
    ),
  );
  console.log("AuditLog MKT_RELAY_GATE ثبت شد + phase0-gate.json نوشته شد.");
}

main().catch((e) => { console.error("FAIL:", e); process.exit(1); }).finally(() => db.$disconnect());
