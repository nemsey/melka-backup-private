/**
 * DIR-MKT-EXTRACT-GO-003 · فاز ۰ — گیت شروع: خواندن وضعیت رله و سینک MKT
 * ---------------------------------------------------------------------------
 * صرفاً خواندن (READ-ONLY) — هیچ فراخوانی شبکه‌ای، هیچ صف‌سازی، هیچ اجرای فاز بعدی.
 * خروجی: JSON صادقانه از RelayDevice · RelayQueue · SyncJobState(melketun)
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

function agoFa(ms: number): string {
  if (!Number.isFinite(ms)) return "نامشخص";
  const m = Math.round(ms / 60_000);
  if (m < 1) return "همین حالا";
  if (m < 60) return `${m} دقیقه پیش`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ساعت پیش`;
  return `${Math.round(h / 24)} روز پیش`;
}

async function main() {
  const now = Date.now();

  // ── ۱) RelayDevice ──
  const devices = await db.relayDevice.findMany({ orderBy: { id: "desc" }, take: 10 });
  const deviceViews = devices.map((d) => {
    const seenAge = d.lastSeenAt ? now - d.lastSeenAt.getTime() : null;
    const beatAge = d.lastHeartbeatAt ? now - d.lastHeartbeatAt.getTime() : null;
    return {
      deviceId: d.deviceId,
      label: d.label,
      enrolledAt: d.enrolledAt?.toISOString() ?? null,
      lastSeenAt: d.lastSeenAt?.toISOString() ?? null,
      lastSeenAgoFa: seenAge === null ? "هرگز" : agoFa(seenAge),
      lastHeartbeatAt: d.lastHeartbeatAt?.toISOString() ?? null,
      heartbeatAgoFa: beatAge === null ? "بدون watchDog (نسل قدیمی)" : agoFa(beatAge),
      revoked: Boolean(d.revokedAt),
      hasEnrollCode: Boolean(d.enrollCode),
      servedCount: d.servedCount,
      errorCount: d.errorCount,
    };
  });

  // ── ۲) صف رله — آخرین فعالیت‌ها (بدون محتوا) ──
  const [queueCounts, lastDone, lastFailed, lastAny] = await Promise.all([
    db.relayQueue.groupBy({ by: ["status"], _count: { _all: true } }),
    db.relayQueue.findFirst({ where: { status: "done" }, orderBy: { completedAt: "desc" }, select: { completedAt: true, url: true, source: true } }),
    db.relayQueue.findFirst({ where: { status: "failed" }, orderBy: { completedAt: "desc" }, select: { completedAt: true, url: true, error: true, source: true } }),
    db.relayQueue.findFirst({ orderBy: { enqueuedAt: "desc" }, select: { enqueuedAt: true, status: true, source: true } }),
  ]);
  // شمارش کارهای melketun در صف (بدون خواندن responseBody)
  const mktQueue = await db.relayQueue.count({ where: { url: { contains: "melketun" } } });

  // ── ۳) SyncJobState ملکتون ──
  const mktSync = await db.syncJobState.findUnique({ where: { jobId: "dept-melketun" } });
  const mktSyncDetail = mktSync?.detailJson ? (() => { try { return JSON.parse(mktSync.detailJson); } catch { return null; } })() : null;

  // ── ۴) وضعیت M2 برای فاز ۵ (شمارش، نه محتوا) ──
  const [m2Total, m2WithName, m2WithMobile, m2MktTotal, m2MktEmptyName, m2MktEmptyNameWithTitle] = await Promise.all([
    db.requestRecord.count(),
    db.requestRecord.count({ where: { OR: [{ customerName: { not: null } }, { rawCustomerName: { not: null } }] } }),
    db.requestRecord.count({ where: { OR: [{ customerMobile: { not: null } }, { rawCustomerMobile: { not: null } }] } }),
    db.requestRecord.count({ where: { tenantId: "melketun" } }),
    db.requestRecord.count({ where: { tenantId: "melketun", AND: [{ customerName: null }, { rawCustomerName: null }] } }),
    db.requestRecord.count({ where: { tenantId: "melketun", AND: [{ customerName: null }, { rawCustomerName: null }, { title: { not: null } }] } }),
  ]);

  // ── ۵) MTB SyncJobState برای فاز ۷ ──
  const mtbJobs = await db.syncJobState.findMany({
    where: { jobId: { in: ["list-m1-arm-listings", "list-m2-arm-requests", "list-m3-transactions", "list-m4-experts", "catalog-listings", "catalog-requests", "main-sync"] } },
    orderBy: { jobId: "asc" },
  });

  // ── حکم رله (عین health.ts ولی بدون بستهٔ سه‌لایه) ──
  const active = devices.find((d) => !d.revokedAt && (d.lastSeenAt || d.lastHeartbeatAt));
  let relayActive = false;
  let relayVerdict = "red";
  if (active?.lastHeartbeatAt) {
    const beatAge = now - active.lastHeartbeatAt.getTime();
    relayActive = beatAge < 120_000; // < ۲ دقیقه (معیار دستور)
    relayVerdict = beatAge < 90_000 ? "green" : "yellow";
  } else if (active?.lastSeenAt) {
    const seenAge = now - active.lastSeenAt.getTime();
    relayActive = seenAge < 120_000;
    relayVerdict = relayActive ? "yellow" : "red";
  }

  const report = {
    at: new Date().toISOString(),
    relay: {
      devices: deviceViews,
      relayActive,
      relayVerdict,
      mktQueueRows: mktQueue,
      queueCounts: queueCounts.map((c) => ({ status: c.status, count: c._count._all })),
      lastDoneAt: lastDone?.completedAt?.toISOString() ?? null,
      lastDoneAgoFa: lastDone?.completedAt ? agoFa(now - lastDone.completedAt.getTime()) : null,
      lastFailed: lastFailed ? { at: lastFailed.completedAt?.toISOString() ?? null, error: (lastFailed.error ?? "").slice(0, 120), source: lastFailed.source } : null,
      lastEnqueuedAt: lastAny?.enqueuedAt?.toISOString() ?? null,
    },
    mktSync: mktSync
      ? { jobId: mktSync.jobId, status: mktSync.status, updatedAt: mktSync.updatedAt.toISOString(), updatedAgoFa: agoFa(now - mktSync.updatedAt.getTime()), detail: mktSyncDetail }
      : null,
    m2Coverage: { m2Total, m2WithName, m2WithMobile, m2MktTotal, m2MktEmptyName, m2MktEmptyNameWithTitle },
    mtbSync: mtbJobs.map((j) => ({ jobId: j.jobId, status: j.status, updatedAt: j.updatedAt.toISOString(), updatedAgoFa: agoFa(now - j.updatedAt.getTime()) })),
  };

  console.log(JSON.stringify(report, null, 2));
}

main()
  .catch((e) => { console.error("FAIL:", e); process.exit(1); })
  .finally(() => db.$disconnect());
