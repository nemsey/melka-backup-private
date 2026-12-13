/**
 * DIR-MASTER-ECOSYSTEM-ORCHESTRATOR — شاهد اجرای کامل «ارکستراتور سشن حاکمیتی»
 * ---------------------------------------------------------------------------
 * عین معماری حکم، مرحله‌به‌مرحله و با مرورگر «واقعی» Chromium:
 *   فاز ۱ — بوت‌استرپ/خزانه: سشن مادر (Cookies + LocalStorage) در خزانهٔ AES-256-GCM
 *           ذخیره می‌شود (مجوز یک‌بار مالک در پس‌زمینه)؛ در حد فاصله رمز است.
 *   فاز ۲ — تزریق سشن مادر (Context Injection): مرورگر Playwright بدون تایپ رمز،
 *           سشن خزانه را مستقیم به Context می‌دمد؛ صفحات مدیریتی پنل بازدید و
 *           دادهٔ مالک/متقاضی از «پاسخ‌های داخلی شبکه» شکار می‌شود.
 *   فاز ۳ — ثبت در دیتابیس ملکا: M1 (اطلاعات مالک با وصلهٔ غیرتهی) + M2 (متقاضی
 *           با upsert) با برچسب دپارتمان (tenantId + source + پیشوند KSH-).
 *   فاز ۴ — صداقت (قانون ۱۶): سشن ردشده توسط سامانه = session_expired صادقانه +
 *           پاک‌سازی خودکار خزانه + بازگشت به auth_requiredِ دقیق (بدون هیچ جعل).
 * خروجی: download/DIR-MASTER-ECOSYSTEM-ORCHESTRATOR-001/e2e-orchestrator.json
 */

import { writeFileSync, mkdirSync } from "node:fs";

/* اتصال یگانه = همان singleton مخزن‌ها (عین Worker تولید: jobs → database) —
   دو اتصال موازی روی SQLite واحد = خطای گذرای disk I/O؛ با singleton پایدار است */
const { db } = await import("/home/z/my-project/src/lib/db.ts");
const OUT = "/home/z/my-project/download/DIR-MASTER-ECOSYSTEM-ORCHESTRATOR-001";
const report: Record<string, unknown> = {
  ranAt: new Date().toISOString(),
  directive: "DIR-MASTER-ECOSYSTEM-ORCHESTRATOR (ثانیاً — Mother Session Injection · Sovereign Session Orchestrator)",
  browser: "real Chromium via Playwright (headless)",
};

/* ── پنل محلی دپارتمان (شبیه‌ساز سامانهٔ دپارتمانی با احراز کوکی سشن) ── */
const panelHtml = `<!doctype html><html lang="fa"><body dir="rtl">پنل مدیریت دپارتمان
<script>
fetch('/api/v1/user/owner/getList').then(r=>r.json()).then(d=>{document.body.dataset.o=JSON.stringify(d)}).catch(()=>{});
fetch('/api/v1/account/request/list').then(r=>r.json()).then(d=>{document.body.dataset.q=JSON.stringify(d)}).catch(()=>{});
</script></body></html>`;

let rejectSession = false;
const server = Bun.serve({
  port: 0,
  fetch: (req) => {
    const url = new URL(req.url);
    const cookie = req.headers.get("cookie") ?? "";
    const authed = !rejectSession && cookie.includes("jahat_session=owner-mother-session-1");
    if (url.pathname === "/api/v1/user/owner/getList") {
      if (!authed) return new Response(JSON.stringify({ message: "دسترسی نامعتبر است" }), { status: 401 });
      return Response.json({ data: [{ estateCode: 1805, ownerName: "مالک سشن مادر", ownerMobile: "09141112233" }] });
    }
    if (url.pathname === "/api/v1/account/request/list") {
      if (!authed) return new Response(JSON.stringify({ message: "دسترسی نامعتبر است" }), { status: 401 });
      return Response.json({ data: [{ requestCode: 901, customerName: "متقاضی سشن مادر", customerMobile: "09122223344", updatedAt: "2026-12-13T08:00:00.000Z" }] });
    }
    return new Response(panelHtml, { headers: { "content-type": "text/html; charset=utf-8" } });
  },
});
const base = `http://127.0.0.1:${server.port}`;

/* ── رجیستری دپارتمان موقتاً به پنل محلی (بازیابی کامل در پایان) ── */
const { JAHAT_DEPARTMENTS } = await import("/home/z/my-project/src/lib/integrations/jahat/departments.ts");
const original = { ...JAHAT_DEPARTMENTS.kalanshahr };
(JAHAT_DEPARTMENTS as unknown as Record<string, unknown>).kalanshahr = { ...original, apiBase: base, website: base };

try {
  /* ═══ فاز ۱ — بوت‌استرپ/خزانه سشن مادر (مجوز یک‌بار مالک) ═══ */
  const { storeMotherSession, readMotherSession, readMotherSessionStatus } =
    await import("/home/z/my-project/src/lib/integrations/jahat/session-vault.ts");

  await db.propertyRecord.deleteMany({ where: { propertyCode: "KSH-1805" } });
  await db.requestRecord.deleteMany({ where: { requestCode: "KSH-901" } });
  await db.departmentSession.deleteMany({ where: { department: "kalanshahr" } });
  await db.propertyRecord.create({
    data: { id: "dir-eco-ev-1805", propertyCode: "KSH-1805", tenantId: "kalanshahr", title: "آگهی شاهد سشن مادر", status: null, ownerName: null },
  });

  const bootstrapped = await storeMotherSession(db, "kalanshahr", {
    cookies: [{ name: "jahat_session", value: "owner-mother-session-1", domain: "127.0.0.1", path: "/", expires: -1, httpOnly: false, secure: false }],
    localStorage: { accessToken: "ksh-mother-jwt-e2e" },
    token: "ksh-mother-jwt-e2e",
    obtainedAt: Date.now(),
    expiresAt: Date.now() + 45 * 60 * 1000,
    via: "headless-login",
  });
  const vaultRow = await db.departmentSession.findUnique({ where: { department: "kalanshahr" } });
  report.vaultBootstrap = {
    stored: bootstrapped,
    encryptedAtRest: vaultRow ? { payloadIsCipher: !vaultRow.payloadEnc.includes("ksh-mother-jwt-e2e") && !vaultRow.payloadEnc.includes("owner-mother-session-1"), cipherPrefix: vaultRow.payloadEnc.slice(0, 16) + "…", via: vaultRow.via } : null,
    readBackRoundtrip: await readMotherSession(db, "kalanshahr").then((m) => ({ token: m?.token, cookies: m?.cookies.length, localStorageKeys: Object.keys(m?.localStorage ?? {}) })),
  };

  /* ═══ فاز ۲+۳ — تزریق سشن مادر به Context مرورگر + شکار شبکه + ثبت M1/M2 ═══ */
  const { runJahatOwnerDiscovery, clearJahatSession } =
    await import("/home/z/my-project/src/lib/integrations/jahat/owner-discovery.ts");
  clearJahatSession("kalanshahr");
  const stage = await runJahatOwnerDiscovery(db, "kalanshahr", { source: "manual" });

  const prop = await db.propertyRecord.findUnique({ where: { propertyCode: "KSH-1805" } });
  const req = await db.requestRecord.findUnique({ where: { requestCode: "KSH-901" } });
  const vaultStatus = await readMotherSessionStatus(db, ["kalanshahr"]);
  report.injectionRun = {
    state: stage.state,
    detail: stage.detail,
    endpoint: stage.endpoint,
    ownerPatched: stage.ownerPatched,
    requestWritten: stage.requestWritten,
    durationMs: stage.durationMs,
  };
  report.registered = {
    m1: prop
      ? { propertyCode: prop.propertyCode, tenantId: prop.tenantId, rawOwnerName: prop.rawOwnerName, rawOwnerMobile: prop.rawOwnerMobile, rawSourceVersion: prop.rawSourceVersion, extractionBatchId: prop.extractionBatchId }
      : null,
    m2: req
      ? { requestCode: req.requestCode, tenantId: req.tenantId, source: req.source, customerName: req.customerName, customerMobile: req.customerMobile }
      : null,
  };
  report.vaultStatusAfterRun = vaultStatus;

  /* ═══ فاز ۴ — صداقت: سشن ردشده = session_expired + پاک‌سازی خزانه ═══ */
  rejectSession = true;
  clearJahatSession("kalanshahr");
  const stageRejected = await runJahatOwnerDiscovery(db, "kalanshahr", { source: "manual" });
  const vaultAfterReject = await db.departmentSession.findUnique({ where: { department: "kalanshahr" } });
  report.rejectedSessionHonesty = {
    state: stageRejected.state,
    detail: stageRejected.detail,
    ownerPatched: stageRejected.ownerPatched,
    requestWritten: stageRejected.requestWritten,
    vaultClearedAfterReject: vaultAfterReject === null,
    note: "سشن ردشده → خزانه خودکار پاک شد و چرخه به auth_requiredِ دقیق برگشت (قانون ۱۶ — هیچ سشن جعلی ساخته نشد)",
  };
} catch (err) {
  report.error = err instanceof Error ? err.message : String(err);
} finally {
  /* بازیابی رجیستری + توقف سرور + پاک‌سازی رکوردهای شاهد (قانون ۲۰) */
  (JAHAT_DEPARTMENTS as unknown as Record<string, unknown>).kalanshahr = original;
  server.stop(true);
  await db.propertyRecord.deleteMany({ where: { propertyCode: "KSH-1805" } });
  await db.requestRecord.deleteMany({ where: { requestCode: "KSH-901" } });
  await db.departmentSession.deleteMany({ where: { department: "kalanshahr" } });
  const { clearJahatSession } = await import("/home/z/my-project/src/lib/integrations/jahat/owner-discovery.ts");
  clearJahatSession("kalanshahr");
  await db.$disconnect?.();
}

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/e2e-orchestrator.json`, JSON.stringify(report, null, 2), "utf-8");
console.log(JSON.stringify(report, null, 2));
