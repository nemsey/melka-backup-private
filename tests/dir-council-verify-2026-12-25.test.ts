/**
 * گارد رگرسیون DIR-COUNCIL-VERIFY-2026-12-25 — ادغام افزایشی detailsJson
 * ---------------------------------------------------------------------------
 * رگرسیون زندهٔ ۱۴۰۵/۱۰/۱۴: وصلهٔ استخر authed کلانشهر («ownerships (authed)» و…)
 * روی detailsJson ردیف‌های M1 نشسته بود؛ سینک کاتالوگ بعدی detailsJson را عیناً
 * بازنویسی کرد و ۶۹۳ ردیف دادهٔ مالکیتی پاک شد. این گارد تضمین می‌کند که
 * runBulkUpsert/mergeDetailsJsonAdditive هرگز افزودنی‌های detailsJson را حذف نکند.
 */
import { describe, expect, it } from "bun:test";
import { mergeDetailsJsonAdditive, runBulkUpsert } from "@/core/repositories/prisma/base";

describe("DIR-COUNCIL-VERIFY-2026-12-25 — mergeDetailsJsonAdditive", () => {
  it("قالب آرایهٔ label/value: برچسب‌های موجود (authed) در بازنویسی سینک محفوظ می‌مانند", () => {
    const existing = JSON.stringify([
      { label: "دپارتمان", value: "KSH" },
      { label: "منبع", value: "https://kalanshahr.com (پلتفرم جهات)" },
      { label: "ownerships (authed)", value: '[{"userId":"u1","percent":100}]' },
    ]);
    const incoming = JSON.stringify([
      { label: "دپارتمان", value: "KSH" },
      { label: "منبع", value: "https://kalanshahr.com (پلتفرم جهات)" },
      { label: "کارشناس", value: "یاسین کاظمی" },
    ]);
    const merged = mergeDetailsJsonAdditive(existing, incoming) as Array<{ label: string; value: unknown }>;
    const labels = merged.map((x) => x.label);
    expect(labels).toContain("ownerships (authed)"); // افزودنی محفوظ ماند
    expect(labels).toContain("کارشناس"); // برچسب تازهٔ سینک نشست
    expect(labels.filter((l) => l === "دپارتمان")).toHaveLength(1); // بدون تکرار
    const dept = merged.find((x) => x.label === "دپارتمان");
    expect(dept?.value).toBe("KSH");
  });

  it("قالب شیء JSON (ASH/MKT): کلید ورودی برنده، کلیدهای موجود محفوظ", () => {
    const existing = JSON.stringify({ source: "ashyaneh-public-site", lat: "38.07", createdAtRaw: "یک سال پیش" });
    const incoming = JSON.stringify({ source: "ashyaneh-public-site", detailEnriched: true });
    const merged = mergeDetailsJsonAdditive(existing, incoming) as Record<string, unknown>;
    expect(merged.lat).toBe("38.07");
    expect(merged.createdAtRaw).toBe("یک سال پیش");
    expect(merged.detailEnriched).toBe(true);
  });

  it("قالب ناهمگون: موجود پابرجا — هرگز داده حذف نمی‌شود", () => {
    const existing = JSON.stringify({ a: 1 });
    const incoming = JSON.stringify([{ label: "x", value: "y" }]);
    const merged = mergeDetailsJsonAdditive(existing, incoming);
    expect(merged).toEqual({ a: 1 });
  });

  it("ورودی تهی = موجود؛ موجود تهی = ورودی", () => {
    expect(mergeDetailsJsonAdditive('{"a":1}', null)).toEqual('{"a":1}');
    expect(mergeDetailsJsonAdditive(null, '{"a":1}')).toEqual('{"a":1}');
  });
});

describe("DIR-COUNCIL-VERIFY-2026-12-25 — runBulkUpsert حافظ detailsJson", () => {
  it("به‌روزرسانی سینک، برچسب authed موجود را حذف نمی‌کند (بازتولید رگرسیون ۱۴۰۵/۱۰/۱۴)", async () => {
    // ردیف موجود با افزودنی authed
    const existingRow: Record<string, unknown> = {
      propertyCode: "KSH-1951",
      detailsJson: JSON.stringify([
        { label: "دپارتمان", value: "KSH" },
        { label: "ownerships (authed)", value: '[{"userId":"689b8af5","percent":100}]' },
      ]),
    };
    const stored: Record<string, unknown> = { ...existingRow };
    const written: Array<Record<string, unknown>> = [];

    await runBulkUpsert({
      rows: [
        {
          propertyCode: "KSH-1951",
          detailsJson: JSON.stringify([
            { label: "دپارتمان", value: "KSH" },
            { label: "کارشناس", value: "یاسین کاظمی" },
          ]),
        },
      ],
      toData: (row) => ({ propertyCode: (row as { propertyCode: string }).propertyCode, detailsJson: (row as { detailsJson: string }).detailsJson }),
      findExisting: () => Promise.resolve(stored),
      createRow: () => Promise.resolve({}),
      updateRow: (data) => {
        written.push(data);
        return Promise.resolve({});
      },
      sourceRunId: "test-run",
    });

    expect(written).toHaveLength(1);
    const details = JSON.parse(String(written[0].detailsJson)) as Array<{ label: string }>;
    const labels = details.map((x) => x.label);
    expect(labels).toContain("ownerships (authed)");
    expect(labels).toContain("کارشناس");
    expect(labels.filter((l) => l === "دپارتمان")).toHaveLength(1);
  });
});
