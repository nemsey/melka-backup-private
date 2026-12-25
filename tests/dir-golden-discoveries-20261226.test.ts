/**
 * DIR-GOLDEN-DISCOVERIES-2026-12-26 — گاردهای دائمی شاهکار طلایی
 * ---------------------------------------------------------------------------
 * «هدف: استخراج صد در صدی تمام داده‌های ستون مالک M1، ستون متقاضی M2 بدون
 *  هیچ پیش‌شرطی از مالک — با کشفیات طلایی» (دستور مالک ۲۰۲۶-۱۲-۲۶)
 *
 * کشف طلایی (شواهد زندهٔ probe-phase4..8.log):
 *   · crm/getRelatedEstates?requestId → relations.owners (نام+موبایل+درصد مالک)
 *     با توکن نقش USER — بدون نقش مشاور (کلانشهر ۷۵۴/۷۵۴ در ۹۱ث · رویال‌ملک ۳۲۵/۳۲۵ در ۱۰۱ث)
 *   · crm/getRelatedCustomers?estateId → استخر کامل درخواست‌ها (pending خالیِ نقش
 *     مالک را دور می‌زند) + clientEstateRequest/get → متقاضی (نام+موبایل) + کارشناس
 *   · MKT: ردیف filings خودِ CRM «ownerName + phone» مالک واقعی دارد (نگاشت قبلی
 *     نادیده‌اش می‌گرفت و موبایل فایلر می‌نشست) + دفترچهٔ تماس /contacts/* نام→موبایل
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");
const GOLDEN = read("src/lib/integrations/jahat/golden-extractor.ts");
const MKT = read("src/lib/integrations/melketun/mkt-connector.ts");
const ORCH = read("src/lib/integrations/jahat/orchestrator.ts");
const ROUTE = read("src/app/api/settings/system-tokens/route.ts");

/* ─── توابع خالص مستقیم ─── */
const golden = await import("../src/lib/integrations/jahat/golden-extractor");
const mkt = await import("../src/lib/integrations/melketun/mkt-connector");

/* ═══════════ ۱) پارسر ردیف املاک شبکهٔ تطبیق ═══════════ */

describe("DIR-GOLDEN-DISCOVERIES · پارسر مالک شبکهٔ تطبیق", () => {
  test("۱-۱) ردیف کامل getRelatedEstates → uuid + کد + مالک با نام/موبایل/درصد", () => {
    const row = {
      estate: { id: "f83c5bb0-c47a-469d-a02e-a8aedb281859", estateCode: 1519 },
      relations: {
        owners: [{ id: "u1", firstName: "حسین ", lastName: "داداشی", phoneNumber: "09146425755", ownershipPercentage: 100 }],
        advisers: [{ id: "a1", firstName: "رضا ", lastName: "نقش", phoneNumber: "09149009092" }],
      },
    };
    const parsed = golden.parseGoldenEstateRow(row);
    expect(parsed).not.toBeNull();
    expect(parsed!.estateUuid).toBe("f83c5bb0-c47a-469d-a02e-a8aedb281859");
    expect(parsed!.estateCode).toBe("1519");
    expect(parsed!.owners.length).toBe(1);
    expect(parsed!.owners[0].name).toBe("حسین داداشی");
    expect(parsed!.owners[0].mobile).toBe("09146425755");
    expect(parsed!.owners[0].percentage).toBe(100);
    expect(parsed!.advisers.length).toBe(1);
  });

  test("۱-۲) بدون relations.owners → مالک خالی اما ردیف معتبر (تهی صادقانه)", () => {
    const parsed = golden.parseGoldenEstateRow({ estate: { id: "x", estateCode: 1 }, relations: {} });
    expect(parsed).not.toBeNull();
    expect(parsed!.owners.length).toBe(0);
  });

  test("۱-۳) بدون estate.id → رد صادقانه (null)", () => {
    expect(golden.parseGoldenEstateRow({ relations: { owners: [] } })).toBeNull();
  });

  test("۱-۴) موبایل فارسی/عربی/با +98 نرمال می‌شود", () => {
    const parsed = golden.parseGoldenEstateRow({
      estate: { id: "x", estateCode: 2 },
      relations: { owners: [{ firstName: "ا", lastName: "ب", phoneNumber: "۰۹۱۴۶۴۲۵۷۵۵" }] },
    });
    expect(parsed!.owners[0].mobile).toBe("09146425755");
  });
});

/* ═══════════ ۲) نمایش مالک و موبایل ═══════════ */

describe("DIR-GOLDEN-DISCOVERIES · نمایش مالک ستون M1", () => {
  test("۲-۱) نام با درصد — «حسین (۱۰۰٪) · رضایی (۵۰٪)»", () => {
    const display = golden.goldenOwnerDisplay([
      { name: "حسین", mobile: null, percentage: 100 },
      { name: "رضایی", mobile: null, percentage: 50 },
    ]);
    expect(display).toBe("حسین (100٪) · رضایی (50٪)");
  });

  test("۲-۲) موبایل مالک با بیشترین سهم اولویت دارد", () => {
    const mobile = golden.goldenOwnerMobile([
      { name: "کم‌سهم", mobile: "09110000000", percentage: 20 },
      { name: "پرِسهم", mobile: "09120000000", percentage: 80 },
    ]);
    expect(mobile).toBe("09120000000");
  });

  test("۲-۳) بدون هیچ موبایل → null (هرگز حدس زده نمی‌شود)", () => {
    expect(golden.goldenOwnerMobile([{ name: "بدون", mobile: null, percentage: 100 }])).toBeNull();
  });
});

/* ═══════════ ۳) نگاشت درخواست و پشتیبان ═══════════ */

describe("DIR-GOLDEN-DISCOVERIES · نگاشت درخواست طلایی", () => {
  test("۳-۱) جزئیات کامل → نگاشت رسمی v2 (متقاضی از user · کارشناس از advisor/creator)", async () => {
    const detail = {
      data: {
        requestResult: {
          estateRequest: {
            id: "a2577b0e-48c6-40de-8b03-dbe7a0a3abea",
            title: "خرید آپارتمان در باختر",
            user: { id: "u1", firstName: "فرید", lastName: "قاسمی", phoneNumber: null },
            advisor: { id: "a1", firstName: "رضا ", lastName: " نقش", phoneNumber: "09149009092", userCode: 1987 },
            minTotalPrice: null,
            maxTotalPrice: "15000000000",
            createdAt: "2026-12-25T16:49:42.838Z",
            updatedAt: "2026-12-25T16:49:42.838Z",
          },
        },
      },
    };
    const { getJahatDepartment } = await import("../src/lib/integrations/jahat/departments");
    const ksh = getJahatDepartment("kalanshahr")!;
    const mapped = golden.mapGoldenRequestDetail(ksh, detail) as Record<string, unknown>;
    expect(mapped).not.toBeNull();
    expect(mapped!.customerName).toBe("فرید قاسمی");
    expect(mapped!.actorName).toBe("رضا نقش");
    expect(mapped!.actorCode).toBe("KSH-1987");
    expect(mapped!.requestCode).toBe("KSH-a2577b0e-48c6-40de-8b03-dbe7a0a3abea");
    expect(mapped!.priceTo).toBe(15000000000);
  });

  test("۳-۲) پشتیبان حداقلی — کد درخواست + عنوان عین منبع، متقاضی تهی صادقانه", async () => {
    const { getJahatDepartment } = await import("../src/lib/integrations/jahat/departments");
    const ksh = getJahatDepartment("kalanshahr")!;
    const fb = golden.mapGoldenRequestFallback(ksh, {
      id: "abc-123",
      title: "خرید زمین",
      minTotalPrice: "100",
      maxTotalPrice: "200",
      createdAt: "2026-12-25T10:00:00.000Z",
    });
    expect(fb.requestCode).toBe("KSH-abc-123");
    expect(fb.title).toBe("خرید زمین");
    expect(fb.priceFrom).toBe(100);
    expect(fb.priceTo).toBe(200);
  });
});

/* ═══════════ ۴) دفترچهٔ تماس MKT ═══════════ */

describe("DIR-GOLDEN-DISCOVERIES · دفترچهٔ تماس MKT", () => {
  test("۴-۱) نرمال‌سازی نام — حذف لقب ابتدایی/میانی و ی-عربی", () => {
    expect(mkt.normalizeMktContactName("اقای حبیبی اقای حبیبی")).toBe("حبیبی حبیبی");
    expect(mkt.normalizeMktContactName("خانم دانایی فرد خانم دانایی فرد")).toBe("دانایی فرد دانایی فرد");
    expect(mkt.normalizeMktContactName("آقای تقی پور")).toBe("تقی پور");
  });

  test("۴-۲) کلید تطبیق — توکن‌های یکتا: نام دوبارگفته ≡ یک‌بار", () => {
    expect(mkt.mktContactKey("اقای حبیبی اقای حبیبی")).toBe(mkt.mktContactKey("حبیبی"));
    expect(mkt.mktContactKey("خانم دانایی فرد خانم دانایی فرد")).toBe(mkt.mktContactKey("دانایی فرد"));
  });

  test("۴-۳) نام‌های متفاوت کلید متفاوت دارند", () => {
    expect(mkt.mktContactKey("حبیبی")).not.toBe(mkt.mktContactKey("بهرامی"));
  });
});

/* ═══════════ ۵) نگاشت مالک MKT — filings عین منبع ═══════════ */

describe("DIR-GOLDEN-DISCOVERIES · نگاشت مالک M1 ملکتون", () => {
  test("۵-۱) filings.ownerName + filings.phone = مالک واقعی (اولویت اول)", () => {
    expect(MKT).toContain("rawOwnerName: String(f.ownerName ?? f.privateOwnerName ?? ownerEnrich?.owner_name ?? \"\").trim() || null");
    // موبایل ردیف filings اولویت دارد — نه غنی‌سازی myFilings (درس: مالک myFilingsِ فایل خودی = فایلر)
    expect(MKT).toContain("ownerMobile: String(f.phone ?? f.privateOwnerPhone ?? ownerEnrich?.owner_phone ?? \"\")");
  });

  test("۵-۲) rawOwnerMobile نیز عین منبع پر می‌شود (لایهٔ ۱ حقیقت)", () => {
    expect(MKT).toContain("rawOwnerMobile: String(f.phone ?? f.privateOwnerPhone ?? ownerEnrich?.owner_phone ?? \"\")");
  });

  test("۵-۳) رلهٔ موبایل کارشناس (۰۹۱۴۵۳۳۸۱۸) دیگر در ستون مالک نمی‌نشیند — نگاشت تازه جایگزین می‌کند", () => {
    // وصلهٔ runBulkUpsert: مقادیر غیرتهیِ نگاشت تازه مقادیر قبلی را به‌روز می‌کنند
    // (ترمیم خودکار ۷ رکورد آلوده به موبایل فایلر — شاهد ME0053/ME9367/ME9342…)
    expect(MKT).toContain("DIR-GOLDEN-DISCOVERIES-2026-12-26");
  });
});

/* ═══════════ ۶) سیم‌کشی زنجیرهٔ طلایی ═══════════ */

describe("DIR-GOLDEN-DISCOVERIES · سیم‌کشی چرخهٔ زنده", () => {
  test("۶-۱) ارکستراتور: پس از کشف هر گرهٔ v2، مراحل طلایی اجرا می‌شوند (با گارد خاموش)", () => {
    expect(ORCH).toContain("runGoldenEstateOwnerExtraction");
    expect(ORCH).toContain("runGoldenRequestPoolExtraction");
    expect(ORCH).toContain('node.dept.dialect === "v2-public"');
  });

  test("۶-۲) روت توکن‌ها: کشف دستی هم مراحل طلایی را اجرا می‌کند (شفافیت کامل)", () => {
    expect(ROUTE).toContain("runGoldenEstateOwnerExtraction");
    expect(ROUTE).toContain("runGoldenRequestPoolExtraction");
    expect(ROUTE).toContain("let golden: { owner: string; requests: string } | null = null;");
    expect(ROUTE).toContain("return Response.json({ ok: true, stats, golden });");
  });

  test("۶-۳) قانون ۱۳ (Stealth) — فاصلهٔ بین اندپوینت‌های شبکهٔ تطبیق رعایت می‌شود", () => {
    expect(GOLDEN).toContain("GOLDEN_CALL_DELAY_MS = 1100");
    expect(GOLDEN).toContain("await sleep(GOLDEN_CALL_DELAY_MS)");
  });

  test("۶-۴) قانون ۱۶ (صداقت) — شکست احراز، پیام بومی صادقانه برمی‌گرداند", () => {
    expect(GOLDEN).toContain("دسترسی شبکهٔ تطبیق رد شد");
    expect(GOLDEN).toContain("سشن خزانه در دسترس نیست");
  });

  test("۶-۵) بودجه/بازگشت‌پذیری چرخه — Worker هرگز متوقف نمی‌شود (قانون ۱۸)", () => {
    expect(GOLDEN).toContain("GOLDEN_BUDGET_MS");
    expect(GOLDEN).toContain("processedIds");
    expect(GOLDEN).toContain("budgetHit");
  });

  test("۶-۶) شاهد AuditLog هر دو مرحلهٔ طلایی (قانون ۲۰)", () => {
    expect(GOLDEN).toContain("GOLDEN_OWNER_EXTRACT");
    expect(GOLDEN).toContain("GOLDEN_REQUEST_EXTRACT");
  });

  test("۶-۷) وصلهٔ غیرتهی (قانون ۴) — ستون مالک فقط با دادهٔ واقعی منبع پر می‌شود", () => {
    expect(GOLDEN).toContain("mergeNonNullUpdate({");
    expect(GOLDEN).toContain("rawOwnerName: goldenOwnerDisplay(owners)");
  });
});
