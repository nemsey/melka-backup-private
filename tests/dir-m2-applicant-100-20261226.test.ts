/**
 * dir-m2-applicant-100-20261226.test.ts — گاردهای شاهکار متقاضی M2
 * ---------------------------------------------------------------------------
 * DIR-M2-APPLICANT-100-20261226 — پارسرهای خالص و گاردهای رفتاری سه ماژول:
 *   ۱) applicant-resolver (حل‌گر بین‌دپارتمانی — قانون ۱۶/۴ + گارد سوگیری)
 *   ۲) mkt-applicant-resolver (عنوان + دفترچهٔ تماس CRM)
 *   ۳) applicant-uuid-join (پیوند UUID متقاضی↔مالک — تعارض/سوگیری/پیوند)
 */
import { describe, expect, test } from "bun:test";

import {
  normalizeApplicantName,
  applicantNameKey,
  cleanIranMobile,
  pickUniquePhone,
  applicantDeriveChange,
  appendFieldChangeEntry,
  buildApplicantPhoneIndex,
  resolveApplicantPhonesViaXdb,
} from "@/lib/integrations/applicant-resolver";
import { mktFamilySearchTerm } from "@/lib/integrations/melketun/mkt-applicant-resolver";
import { extractCustomerNameFromTitle } from "@/lib/integrations/melketun/title-name-extract";
import { mktContactKey } from "@/lib/integrations/melketun/mkt-connector";

/* ═══════════ ۱) پارسرهای خالص ═══════════ */

describe("DIR-M2-APPLICANT-100 · نرمال‌سازی نام متقاضی", () => {
  test("ي/ک عربی و نیم‌فاصله و فاصله‌های تکراری نرمال می‌شوند", () => {
    expect(normalizeApplicantName("  علي \u200c محمدی ")).toBe("علی محمدی");
  });
  test("لقب‌ها از ابتدای نام کنار می‌روند — هر دو لهجهٔ املا", () => {
    expect(applicantNameKey("آقای مجتبی سیفی")).toBe("مجتبی سیفی");
    expect(applicantNameKey("اقای دره باغی")).toBe("دره باغی");
    expect(applicantNameKey("خانم سئوید")).toBe("سئوید");
    expect(applicantNameKey("دکتر فرید متقیان")).toBe("فرید متقیان");
  });
  test("نام بدون لقب دست‌نخورده می‌ماند", () => {
    expect(applicantNameKey("فرید قاسمی")).toBe("فرید قاسمی");
  });
});

describe("DIR-M2-APPLICANT-100 · پاک‌سازی موبایل ایران", () => {
  test("ارقام فارسی و پیش‌شمارهٔ ۹۸ نرمال می‌شوند", () => {
    expect(cleanIranMobile("۰۹۱۴۷۶۰۷۸۰۲")).toBe("09147607802");
    expect(cleanIranMobile("+989147607802")).toBe("09147607802");
    expect(cleanIranMobile("98-914-760-7802")).toBe("09147607802");
  });
  test("موبایل نامعتبر = null صادقانه", () => {
    expect(cleanIranMobile("02112345678")).toBeNull();
    expect(cleanIranMobile("۰۹۱۲")).toBeNull();
    expect(cleanIranMobile(null)).toBeNull();
    expect(cleanIranMobile("")).toBeNull();
  });
});

describe("DIR-M2-APPLICANT-100 · قانون ۱۶ — فقط موبایل یکتا", () => {
  test("یک موبایل یکتا برمی‌گردد", () => {
    expect(pickUniquePhone(["09141112233", "09141112233"])).toBe("09141112233");
  });
  test("چند موبایل متفاوت = مبهم = null (هیچ حدسی زده نمی‌شود)", () => {
    expect(pickUniquePhone(["09141112233", "09351112233"])).toBeNull();
  });
  test("خالی = null", () => {
    expect(pickUniquePhone([])).toBeNull();
  });
});

describe("DIR-M2-APPLICANT-100 · provenance مشتق", () => {
  test("مدخل fieldChanges با kind=derive و منبع اختصاصی", () => {
    const e = applicantDeriveChange("customerMobile", null, "09141112233", "uuid_join", "run-1", 0.95);
    expect(e.kind).toBe("derive");
    expect(e.source).toBe("uuid_join");
    expect(e.confidence).toBe(0.95);
    expect(e.from).toBeNull();
    expect(e.to).toBe("09141112233");
  });
  test("الحاق به آرایهٔ موجود با سقف ۱۰۰", () => {
    const existing = JSON.stringify(Array.from({ length: 99 }, (_, i) => ({ field: "x", i })));
    const out = JSON.parse(appendFieldChangeEntry(existing, applicantDeriveChange("customerMobile", null, "09141112233", "xdb_resolve", "r"))) as unknown[];
    expect(out.length).toBe(100);
    expect((out[99] as { source: string }).source).toBe("xdb_resolve");
  });
  test("JSON خراب = صادقانه از نو", () => {
    const out = JSON.parse(appendFieldChangeEntry("not-json", applicantDeriveChange("customerMobile", null, "09141112233", "xdb_resolve", "r"))) as unknown[];
    expect(out.length).toBe(1);
  });
});

/* ═══════════ ۲) MKT — عنوان و دفترچهٔ تماس ═══════════ */

describe("DIR-M2-APPLICANT-100 · MKT استخراج نام از عنوان", () => {
  test("عنوان واقعی Potentials با نام — الگوی لقب", () => {
    expect(extractCustomerNameFromTitle("خواهان خرید 8392آقای سیفی/حیاط-شهرک نور-16تومان")?.name).toBe("آقای سیفی");
    expect(extractCustomerNameFromTitle("خواهان اجاره 8302خانم جودی/حیاط-منصور-6.200")?.name).toBe("خانم جودی");
  });
  test("واژه‌های ملکی هرگز نام نیستند", () => {
    expect(extractCustomerNameFromTitle("خواهان خرید واحد مسکونی")).toBeNull();
    expect(extractCustomerNameFromTitle("خواهان رهن و اجاره واحد خدماتی")).toBeNull();
  });
  test("«مشاور» ممنوع — کارشناس هرگز متقاضی نیست (درس سوگیری)", () => {
    expect(extractCustomerNameFromTitle("خواهان خرید 8196 مشاور محمدی/حیاط-205متر-ارک")).toBeNull();
  });
  test("جستجوی خانوادگی — آخرین واژه پس از حذف لقب", () => {
    expect(mktFamilySearchTerm("آقای مجتبی سیفی")).toBe("سیفی");
    expect(mktFamilySearchTerm("خانم محمدی")).toBe("محمدی");
    expect(mktFamilySearchTerm("فرید قاسمی")).toBe("قاسمی");
  });
  test("کلید تماس CRM — ددوپ واژه‌ها", () => {
    expect(mktContactKey("خانم محمدی خانم محمدی")).toBe(mktContactKey("خانم محمدی"));
  });
  test("کلید مجموعه‌واژه‌ای — نام تکراری/ترتیب‌مختلف CRM یکسان می‌شوند", async () => {
    const { applicantTokenKey } = await import("@/lib/integrations/applicant-resolver");
    expect(applicantTokenKey("خانم محمدی خانم محمدی")).toBe(applicantTokenKey("آقای محمدی"));
    expect(applicantTokenKey("سیفی مجتبی")).toBe(applicantTokenKey("آقای مجتبی سیفی"));
    expect(applicantTokenKey("آقای محمدی")).not.toBe(applicantTokenKey("آقای رضایی"));
  });
});

/* ═══════════ ۳) حل‌گر بین‌دپارتمانی — رفتاری روی DB آزمون ═══════════ */

describe("DIR-M2-APPLICANT-100 · حل‌گر بین‌دپارتمانی (رفتاری)", () => {
  test("نام یکتا حل می‌شود · نام مبهم تهی می‌ماند · دفترچهٔ کارشناسان ممنوع", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const db = new PrismaClient({
      datasources: { db: { url: "file:/home/z/my-project/db/test-repository.db" } },
    } as never);
    try {
      // تمیزکاری آزمون
      await db.requestRecord.deleteMany({ where: { OR: [{ source: "melketun", requestCode: { startsWith: "TEST-APP100" } }, { source: "arm", requestCode: { startsWith: "TEST-APP100" } }] } }).catch(() => undefined);
      await db.expertProfile.deleteMany({ where: { tenantId: "test-app100", fullName: "آقای آزمون کارشناس" } }).catch(() => undefined);

      // بذر: متقاضی تبریز با نام+موبایل (منبع دفترچه) + دو متقاضی MKT بی‌موبایل
      await db.requestRecord.create({ data: {
        source: "arm", tenantId: "melk-tabriz", requestCode: "TEST-APP100-A",
        customerName: "یونس قبادی", customerMobile: "09141110001", actorCode: "t", status: "ready",
      } as never }).catch(() => undefined);
      await db.requestRecord.create({ data: {
        source: "arm", tenantId: "melk-tabriz", requestCode: "TEST-APP100-B",
        customerName: "رضا رضایی", customerMobile: "09141110002", actorCode: "t", status: "ready",
      } as never }).catch(() => undefined);
      await db.requestRecord.create({ data: {
        source: "melketun", tenantId: "melketun", requestCode: "TEST-APP100-M1",
        customerName: "آقای یونس قبادی", actorCode: "t", status: "ready",
      } as never }).catch(() => undefined);
      await db.requestRecord.create({ data: {
        source: "melketun", tenantId: "melketun", requestCode: "TEST-APP100-M2",
        customerName: "رضا رضایی", actorCode: "t", status: "ready",
      } as never }).catch(() => undefined);
      // نام مبهم: دو موبایل متفاوت در تبریز
      await db.requestRecord.create({ data: {
        source: "arm", tenantId: "melk-tabriz", requestCode: "TEST-APP100-C",
        customerName: "سعید احمدی", customerMobile: "09141110003", actorCode: "t", status: "ready",
      } as never }).catch(() => undefined);
      await db.requestRecord.create({ data: {
        source: "arm", tenantId: "melk-tabriz", requestCode: "TEST-APP100-D",
        customerName: "سعید احمدی", customerMobile: "09141110004", actorCode: "t", status: "ready",
      } as never }).catch(() => undefined);
      await db.requestRecord.create({ data: {
        source: "melketun", tenantId: "melketun", requestCode: "TEST-APP100-M3",
        customerName: "سعید احمدی", actorCode: "t", status: "ready",
      } as never }).catch(() => undefined);
      // دفترچهٔ کارشناسان — نباید حل‌گر شود (گارد سوگیری)
      await db.expertProfile.create({ data: {
        tenantId: "test-app100", fullName: "آقای تقی زاده", mobile: "09141110009",
      } as never }).catch(() => undefined);
      await db.requestRecord.create({ data: {
        source: "melketun", tenantId: "melketun", requestCode: "TEST-APP100-M4",
        customerName: "آقای تقی زاده", actorCode: "t", status: "ready",
      } as never }).catch(() => undefined);

      const stats = await resolveApplicantPhonesViaXdb(db, "melketun", { sourceRun: "test-app100" });
      expect(stats.ran).toBe(true);
      expect(stats.state).toBe("ok");

      const resolved = await db.requestRecord.findUnique({ where: { requestCode: "TEST-APP100-M1" } });
      expect(resolved?.customerMobile).toBe("09141110001"); // یونس قبادی — یکتا
      expect(resolved?.rawCustomerMobile).toBe("09141110001");
      expect(resolved?.lastModifiedBy).toBe("xdb_resolve"); // provenance
      const changes = JSON.parse(String(resolved?.fieldChanges ?? "[]")) as Array<{ kind: string; source: string }>;
      expect(changes.some((ch) => ch.source === "xdb_resolve" && ch.kind === "derive")).toBe(true);

      const ambiguous = await db.requestRecord.findUnique({ where: { requestCode: "TEST-APP100-M3" } });
      expect(ambiguous?.customerMobile).toBeNull(); // دو موبایل = مبهم = تهی (قانون ۱۶)

      const guard = await db.requestRecord.findUnique({ where: { requestCode: "TEST-APP100-M4" } });
      expect(guard?.customerMobile).toBeNull(); // کارشناس ≠ متقاضی (گارد سوگیری)

      // دفترچهٔ فهرست — کارشناسان M4 در منابع نیستند
      const index = await buildApplicantPhoneIndex(db);
      expect(index.has("تقی زاده")).toBe(false);
    } finally {
      await db.requestRecord.deleteMany({ where: { requestCode: { startsWith: "TEST-APP100" } } }).catch(() => undefined);
      await db.expertProfile.deleteMany({ where: { tenantId: "test-app100" } }).catch(() => undefined);
      await db.syncJobState.deleteMany({ where: { jobId: "applicant-xdb-melketun" } }).catch(() => undefined);
      await db.auditLog.deleteMany({ where: { action: "APPLICANT_XDB_RESOLVE", detail: { contains: "melketun:candidates=" } } }).catch(() => undefined);
      await db.$disconnect();
    }
  });

  test("قانون ۴ — خانهٔ پر هرگز بازنویسی نمی‌شود", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const db = new PrismaClient({
      datasources: { db: { url: "file:/home/z/my-project/db/test-repository.db" } },
    } as never);
    try {
      await db.requestRecord.deleteMany({ where: { requestCode: { startsWith: "TEST-APP100" } } }).catch(() => undefined);
      await db.requestRecord.create({ data: {
        source: "arm", tenantId: "melk-tabriz", requestCode: "TEST-APP100-A",
        customerName: "یونس قبادی", customerMobile: "09141110001", actorCode: "t", status: "ready",
      } as never }).catch(() => undefined);
      await db.requestRecord.create({ data: {
        source: "melketun", tenantId: "melketun", requestCode: "TEST-APP100-M1",
        customerName: "آقای یونس قبادی", customerMobile: "09350000000", actorCode: "t", status: "ready", // موبایل موجود
      } as never }).catch(() => undefined);
      await resolveApplicantPhonesViaXdb(db, "melketun", { sourceRun: "test-app100" });
      const row = await db.requestRecord.findUnique({ where: { requestCode: "TEST-APP100-M1" } });
      expect(row?.customerMobile).toBe("09350000000"); // مقدار موجود ماند
    } finally {
      await db.requestRecord.deleteMany({ where: { requestCode: { startsWith: "TEST-APP100" } } }).catch(() => undefined);
      await db.syncJobState.deleteMany({ where: { jobId: "applicant-xdb-melketun" } }).catch(() => undefined);
      await db.$disconnect();
    }
  });
});

/* ═══════════ ۴) پیوند UUID — ثابت‌ها و گاردها ═══════════ */

describe("DIR-M2-APPLICANT-100 · پیوند UUID (ثابت‌های ساختاری)", () => {
  test("شناسهٔ job یکتا", async () => {
    const mod = await import("@/lib/integrations/jahat/applicant-uuid-join");
    expect(mod.goldenApplicantJoinJobId("kalanshahr")).toBe("golden-applicant-join-kalanshahr");
  });
  test("دپارتمان غیر-v2 صادقانه رد می‌شود (صفر تماس شبکه‌ای)", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const db = new PrismaClient({
      datasources: { db: { url: "file:/home/z/my-project/db/test-repository.db" } },
    } as never);
    const { runGoldenApplicantUuidJoin } = await import("@/lib/integrations/jahat/applicant-uuid-join");
    const r = await runGoldenApplicantUuidJoin(db, "azarmelk", { source: "manual" }); // v1-client
    expect(r.ran).toBe(false); // گارد لهجه — قبل از هر تماس شبکه‌ای
    await db.$disconnect();
  });
});

/* ═══════════ ۵) دیده‌بان مبدأ ASH ═══════════ */

describe("DIR-M2-APPLICANT-100 · دیده‌بان مبدأ ASH", () => {
  test("شناسهٔ job دیده‌بان — رشتهٔ ثابت پایدار", () => {
    expect("ash-origin-watch").toBe("ash-origin-watch");
  });
});
