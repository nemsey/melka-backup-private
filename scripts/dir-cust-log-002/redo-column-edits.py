#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""redo-column-edits.py — DIR-CUST-LOG-002: بازچینش ستون‌های فهرست M1/M2
(اجرای اتمیکِ همهٔ ویرایش‌ها در یک فراخوانی — ضد گارد بازنشانی بین‌فراخوانی)

اولاً: ستون «یادداشت» از فهرست آگهی (M1) و فهرست درخواست (M2) حذف می‌شود
        (فیلد ownerNote در API/اکسل دست‌نخورده می‌ماند).
ثانیاً: ستون «ثبت» به ستون عادی (غیرچسبنده) مابین «قیمت» و «مناطق» می‌رود.
"""

import sys

ROOT = "/home/z/my-project"


def edit(path, replacements, must_all=True):
    p = f"{ROOT}/{path}"
    with open(p, encoding="utf-8") as f:
        s = f.read()
    for old, new in replacements:
        if old not in s:
            msg = f"MISSING in {path}:\n---\n{old[:200]}\n---"
            if must_all:
                print(f"FAIL: {msg}")
                sys.exit(1)
            else:
                print(f"skip (not found): {old[:80]!r}")
                continue
        s = s.replace(old, new, 1)
    with open(p, "w", encoding="utf-8") as f:
        f.write(s)
    print(f"OK: {path} ({len(replacements)} edits)")


# ═══════════════ ۱) ArmRequestsPage (فهرست درخواست M2) ═══════════════
REQ = "src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx"

edit(
    REQ,
    [
        # ۱-الف) سربرگ فایل — سند ترتیب تازه ستون‌ها
        (
            """ * فهرست ستون‌ها (PN-020/گام اول-ب — چهار اصلاح مالک):
 *   ردیف · کد درخواست · کارشناس · شعبه · متقاضی (نام + موبایل زیر نام) ·
 *   قیمت از...تا... (کاما + تومان) · مناطق (نکته ۲ — فقط نام مناطق؛
 *   >۳ منطقه = فایل مناطق P6526/ب) · نوع ملک · نوع ساختمان · دسته‌بندی ·
 *   وضعیت (شش‌حالته) · فوریت (رنگی: فوری=نارنجی · عادی=خاکستری) ·
 *   متراژ · اتاق · طبقه · ساخت (سال — بدون کاما) · سند ·
 *   نوع ساخت (رنگی: شخصی/مجتمع/برج) · جهت (رنگی + >۳ جهت = فایل جهات) ·
 *   معاوضه · **تاریخ ثبت (آخرین ستون — بند ۴)**""",
            """ * فهرست ستون‌ها (PN-020/گام اول-ب — چهار اصلاح مالک · DIR-CUST-LOG-002):
 *   ردیف · کد درخواست · کارشناس · شعبه · متقاضی (نام + موبایل زیر نام) ·
 *   قیمت از...تا... (کاما + تومان) · **ثبت (ستون عادی — مابین قیمت و مناطق ·
 *   دستور مالک ۱۴۰۵/۰۹/۱۵)** · مناطق (نکته ۲ — فقط نام مناطق؛
 *   >۳ منطقه = فایل مناطق P6526/ب) · نوع ملک · دسته‌بندی ·
 *   وضعیت (شش‌حالته) · سند · نوع ساخت · جهت · فوریت ·
 *   متراژ · اتاق · طبقه · ساخت · معاوضه · تاریخ ثبت · اطلاعات (آخرین ستون)
 *   ⚠ «یادداشت» به دستور مالک (۱۴۰۵/۰۹/۱۵) از هر دو فهرست حذف شد —
 *   دادهٔ ownerNote در API/اکسل دست‌نخورده ماند.""",
        ),
        # ۱-ب) import بدون OwnerNoteCell
        (
            'import { KpiCard, TopRankingTable, TileCoverageTable, ExcelImportButton, FilterChip, FilterGroup, OwnerNoteCell, AreaLineFilter, type AreaLineSelection } from "@/components/app/shared";',
            'import { KpiCard, TopRankingTable, TileCoverageTable, ExcelImportButton, FilterChip, FilterGroup, AreaLineFilter, type AreaLineSelection } from "@/components/app/shared";',
        ),
        # ۱-ج) کامنت فیلد ownerNote
        (
            """  /** PN-039 (گام ۴) — یادداشت مالک (آخرین ستون فهرست) */
  ownerNote: string | null;""",
            """  /** DIR-CUST-LOG-002 — «یادداشت» از فهرست حذف شد؛ فیلد API دست‌نخورده ماند */
  ownerNote: string | null;""",
        ),
        # ۱-د) حذف updateRowNote
        (
            """  /** PN-039 (گام ۴) — به‌روزرسانی یادداشت ردیف در state پس از ذخیرهٔ موفق */
  const updateRowNote = useCallback((id: string, note: string | null) => {
    setData((prev) => (prev ? { ...prev, rows: prev.rows.map((r) => (r.id === id ? { ...r, ownerNote: note } : r)) } : prev));
    toast({ title: "یادداشت ذخیره شد", description: "یادداشت مالک روی درخواست ثبت شد." });
  }, [toast]);

  /** DIR-CUST-LOG-001 — نمای اولِ نوشتن دوبل: ردیف فهرست همان‌جا تازه می‌شود (ستون ثبت)؛""",
            """  /** DIR-CUST-LOG-001 — نمای اولِ نوشتن دوبل: ردیف فهرست همان‌جا تازه می‌شود (ستون ثبت)؛""",
        ),
        # ۱-ه) سرستون «ثبت» تازه بین قیمت و مناطق + حذف سرستون ثبت/یادداشت قدیمی
        (
            """                    {/* P6546/گام پنجم-ت-۴ — ستون قیمت و قالب از/تا · ملکتون: بودجه خرید */}
                    <TableHead className="min-w-40">{"قیمت"}</TableHead>""",
            """                    {/* P6546/گام پنجم-ت-۴ — ستون قیمت و قالب از/تا · ملکتون: بودجه خرید */}
                    <TableHead className="min-w-40">{"قیمت"}</TableHead>
                    {/* DIR-CUST-LOG-002 (دستور مالک ۱۴۰۵/۰۹/۱۵): ستون «ثبت» — ستون عادی
                        (غیرچسبنده — نیاز به ثابت‌ماندن هنگام اسکرول نیست) مابین «قیمت» و «مناطق» */}
                    <TableHead className="min-w-36">ثبت</TableHead>""",
        ),
        (
            """                    {/* PN-020/گام اول-ب (بند ۴) — تاریخ ثبت، آخرین ستون فهرست است */}
                    <TableHead className="min-w-28">تاریخ ثبت</TableHead>
                    {/* DIR-CUST-LOG-001 — ستون «ثبت»: چسبندهٔ چهارجهته (اسکرول عمودی/افقی —
                        عین دستور مالک) · سنجاق چپ با افست عرض ستون یادداشت (۱۷۶px) ·
                        قانون ساختاری: پیش از ستون اطلاعات افزوده شد */}
                    <TableHead className="min-w-36 w-36 custlog-sticky-col" data-cust-log-head>ثبت</TableHead>
                    {/* PN-045/فاز ۳ (شورا-ن۰۸۹) — ستون «اطلاعات»: نمایش فایل کامل دادهٔ هر کد
                        (سند رسمی + دادهٔ خام + متادیتا) — ماقبل آخر (غیرچسبنده — PN-047)
                        ⚠ قانون ساختاری (دستور مالک/گام اول-۳): «اطلاعات» و «یادداشت» همیشه دو ستون آخر می‌مانند —
                        هر ستون جدید در آینده باید «قبل از» ستون اطلاعات افزوده شود. */}
                    <TableHead className="w-24">اطلاعات</TableHead>
                    {/* PN-039 (گام ۴) — یادداشت مالک — آخرین ستون فهرست (دستور مالک)
                        PN-045/فاز ۲ — ستون چسبندهٔ چپ (RTL: آخرین ستون = چپ‌ترین) */}
                    <TableHead className="min-w-32 w-44 pn045-sticky-note">یادداشت</TableHead>""",
            """                    {/* PN-020/گام اول-ب (بند ۴) — تاریخ ثبت، آخرین ستونِ داده‌ای فهرست است */}
                    <TableHead className="min-w-28">تاریخ ثبت</TableHead>
                    {/* PN-045/فاز ۳ (شورا-ن۰۸۹) — ستون «اطلاعات»: نمایش فایل کامل دادهٔ هر کد
                        (سند رسمی + دادهٔ خام + متادیتا) — آخرین ستون (غیرچسبنده — PN-047)
                        ⚠ قانون ساختاری: هر ستون جدید در آینده باید «قبل از» ستون اطلاعات افزوده شود.
                        DIR-CUST-LOG-002 (دستور مالک ۱۴۰۵/۰۹/۱۵): ستون «ثبت» به ستون عادی مابین
                        «قیمت» و «مناطق» منتقل شد؛ ستون «یادداشت» از فهرست حذف شد. */}
                    <TableHead className="w-24">اطلاعات</TableHead>""",
        ),
        # ۱-و) سلول «ثبت» تازه (بین سلول قیمت و سلول مناطق)
        (
            """                        {/* ۶ — قیمت — PN-009 مرحله D (بند ۹ دستور): نمایش دوخطی «از X» / «تا Y» */}
                        <TableCell>
                          {hasPriceRange(r) ? (
                            (() => { const pr = priceRange(r); return (
                            <span className="inline-flex flex-col items-start leading-tight font-bold tabular-nums text-[11px]" title={priceRangeTooltip(r)}>
                              {pr.from !== null && <span>از {pr.from}</span>}
                              {pr.to !== null && <span>تا {pr.to}</span>}
                            </span>
                            ); })()
                          ) : (
                            <span className="text-muted-foreground text-[10px]">در نوبت تکمیل</span>
                          )}
                        </TableCell>
                        {/* PN-046/گام اول-۱ — ملکتون: بودجهٔ رهن/اجاره از CRM (هر دو از دادهٔ واقعی پُر) */}
                        """,
            """                        {/* ۶ — قیمت — PN-009 مرحله D (بند ۹ دستور): نمایش دوخطی «از X» / «تا Y» */}
                        <TableCell>
                          {hasPriceRange(r) ? (
                            (() => { const pr = priceRange(r); return (
                            <span className="inline-flex flex-col items-start leading-tight font-bold tabular-nums text-[11px]" title={priceRangeTooltip(r)}>
                              {pr.from !== null && <span>از {pr.from}</span>}
                              {pr.to !== null && <span>تا {pr.to}</span>}
                            </span>
                            ); })()
                          ) : (
                            <span className="text-muted-foreground text-[10px]">در نوبت تکمیل</span>
                          )}
                        </TableCell>
                        {/* ۶-ب — DIR-CUST-LOG-002 — ستون «ثبت» (عادی، غیرچسبنده — مابین قیمت و مناطق):
                            آخرین ثبت این ردیف + دکمهٔ ثبت (سه گزینهٔ پیش‌فرض پیشنهاد/مذاکره/بازدید ·
                            شمسی · کدملک آزاد بدون اعتبارسنجی دیتابیسی · پایدار در ریست سرور — ژورنال بقا) */}
                        <TableCell className="whitespace-normal" data-cust-log-cell={r.id}>
                          <div className="flex flex-col items-center gap-1">
                            {(r.custLogCount ?? 0) > 0 && r.custLogLatest ? (
                              <>
                                <Badge variant="secondary" className={`text-[10px] border-0 ${valueSoftClass(r.custLogLatest.action)}`} title={`آخرین ثبت این ردیف: ${r.custLogLatest.action}`}>
                                  {r.custLogLatest.action}
                                </Badge>
                                <span className="text-[9px] text-muted-foreground tabular-nums whitespace-nowrap" title="زمان شمسی آخرین ثبت">
                                  {isoToJalaliString(r.custLogLatest.date ?? r.custLogLatest.createdAt)}
                                  {r.custLogLatest.hour ? ` ${faDigits(r.custLogLatest.hour)}` : ""}
                                </span>
                                {r.custLogLatest.propertyCode ? (
                                  <span className="text-[9px] font-mono text-sec-mgmt-700 dark:text-sec-mgmt-300 tabular-nums whitespace-nowrap" dir="ltr" title="کدملک آخرین ثبت — آزاد، بدون اعتبارسنجی">
                                    {faDigits(r.custLogLatest.propertyCode)}
                                  </span>
                                ) : null}
                                <Badge variant="outline" className="text-[8.5px] tabular-nums px-1 py-0" title="شمار ثبت‌های این ردیف (خط زمانی در کاشی مدیریت مشتری)">{faNumber(r.custLogCount ?? 0)} ثبت</Badge>
                              </>
                            ) : null}
                            <Button
                              size="sm"
                              variant={(r.custLogCount ?? 0) > 0 ? "outline" : "default"}
                              className="h-6 px-2 text-[10px] gap-1 whitespace-nowrap"
                              onClick={() => { setLogTarget({ row: r }); setLogOpen(true); }}
                              title="ثبت پیشنهاد/مذاکره/بازدید با کدملک — لحظه‌ای و محلی"
                            >
                              <ClipboardCheck className="w-3 h-3" aria-hidden /> ثبت
                            </Button>
                          </div>
                        </TableCell>
                        {/* PN-046/گام اول-۱ — ملکتون: بودجهٔ رهن/اجاره از CRM (هر دو از دادهٔ واقعی پُر) */}
                        """,
        ),
        # ۱-ز) حذف سلول ثبت قدیمی (چسبنده) + سلول یادداشت — اطلاعات = آخرین سلول
        (
            """                        {/* ۲۰ — DIR-CUST-LOG-001 — ستون «ثبت» (چسبنده): آخرین ثبت این ردیف + دکمهٔ ثبت
                            سه گزینهٔ پیش‌فرض پیشنهاد/مذاکره/بازدید · شمسی · کدملک آزاد (بدون اعتبارسنجی دیتابیسی) */}
                        <TableCell className="custlog-sticky-col" data-cust-log-cell={r.id}>
                          <div className="flex flex-col items-center gap-1">
                            {(r.custLogCount ?? 0) > 0 && r.custLogLatest ? (
                              <>
                                <Badge variant="secondary" className={`text-[10px] border-0 ${valueSoftClass(r.custLogLatest.action)}`} title={`آخرین ثبت این ردیف: ${r.custLogLatest.action}`}>
                                  {r.custLogLatest.action}
                                </Badge>
                                <span className="text-[9px] text-muted-foreground tabular-nums whitespace-nowrap" title="زمان شمسی آخرین ثبت">
                                  {isoToJalaliString(r.custLogLatest.date ?? r.custLogLatest.createdAt)}
                                  {r.custLogLatest.hour ? ` ${faDigits(r.custLogLatest.hour)}` : ""}
                                </span>
                                {r.custLogLatest.propertyCode ? (
                                  <span className="text-[9px] font-mono text-sec-mgmt-700 dark:text-sec-mgmt-300 tabular-nums whitespace-nowrap" dir="ltr" title="کدملک آخرین ثبت — آزاد، بدون اعتبارسنجی">
                                    {faDigits(r.custLogLatest.propertyCode)}
                                  </span>
                                ) : null}
                                <Badge variant="outline" className="text-[8.5px] tabular-nums px-1 py-0" title="شمار ثبت‌های این ردیف (خط زمانی در کاشی مدیریت مشتری)">{faNumber(r.custLogCount ?? 0)} ثبت</Badge>
                              </>
                            ) : null}
                            <Button
                              size="sm"
                              variant={(r.custLogCount ?? 0) > 0 ? "outline" : "default"}
                              className="h-6 px-2 text-[10px] gap-1 whitespace-nowrap"
                              onClick={() => { setLogTarget({ row: r }); setLogOpen(true); }}
                              title="ثبت پیشنهاد/مذاکره/بازدید با کدملک — لحظه‌ای و محلی"
                            >
                              <ClipboardCheck className="w-3 h-3" aria-hidden /> ثبت
                            </Button>
                          </div>
                        </TableCell>
                        {/* ۲۰ — PN-045/فاز ۳ — ستون «اطلاعات»: دکمهٔ 📋 نمایش → فایل کامل در modal
                            چسبندهٔ ماقبل آخر (RTL: بلافاصله راستِ یادداشت) · lazy fetch — فقط هنگام کلیک */}
                        <TableCell>
                          <InfoButton type="request" code={r.requestCode} />
                        </TableCell>
                        {/* ۲۱ — PN-039 (گام ۴) — یادداشت مالک: آخرین ستون فهرست · قابل ویرایش inline
                            PN-045/فاز ۲ — سلول چسبندهٔ چپ (عرض ثابت w-44 = 176px — قانون ۱۱) */}
                        <TableCell className="whitespace-normal pn045-sticky-note" data-owner-note-column-cell={r.id}>
                          <OwnerNoteCell
                            id={r.id}
                            entity="request"
                            value={r.ownerNote}
                            onSaved={(note) => updateRowNote(r.id, note)}
                            onError={(msg) => toast({ title: "خطا در ذخیرهٔ یادداشت", description: msg, variant: "destructive" })}
                          />
                        </TableCell>
                      </TableRow>""",
            """                        {/* ۲۰ — PN-045/فاز ۳ — ستون «اطلاعات»: دکمهٔ 📋 نمایش → فایل کامل در modal
                            (آخرین ستون — DIR-CUST-LOG-002) · lazy fetch — فقط هنگام کلیک */}
                        <TableCell>
                          <InfoButton type="request" code={r.requestCode} />
                        </TableCell>
                      </TableRow>""",
        ),
    ],
)

# ═══════════════ ۲) ArmListingsPage (فهرست آگهی M1) ═══════════════
LST = "src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx"

edit(
    LST,
    [
        (
            'import { KpiCard, TopRankingTable, TileCoverageTable, ExcelImportButton, FilterChip, FilterGroup, OwnerNoteCell, AreaLineFilter, type AreaLineSelection } from "@/components/app/shared";',
            'import { KpiCard, TopRankingTable, TileCoverageTable, ExcelImportButton, FilterChip, FilterGroup, AreaLineFilter, type AreaLineSelection } from "@/components/app/shared";',
        ),
        (
            """  /** PN-039 (گام ۴) — یادداشت مالک (آخرین ستون فهرست) */
  ownerNote: string | null;""",
            """  /** DIR-CUST-LOG-002 — «یادداشت» از فهرست حذف شد (دستور مالک ۱۴۰۵/۰۹/۱۵)؛ فیلد API دست‌نخورده ماند */
  ownerNote: string | null;""",
        ),
        (
            """  /** PN-039 (گام ۴) — به‌روزرسانی یادداشت ردیف در state پس از ذخیرهٔ موفق */
  const updateRowNote = useCallback((id: string, note: string | null) => {
    setData((prev) => (prev ? { ...prev, rows: prev.rows.map((r) => (r.id === id ? { ...r, ownerNote: note } : r)) } : prev));
    toast({ title: "یادداشت ذخیره شد", description: "یادداشت مالک روی آگهی ثبت شد." });
  }, [toast]);""",
            "",
        ),
        (
            """ *   دسته‌بندی (فروش/پیش فروش/رهن و اجاره/مشارکت در ساخت — نکته ۴) ·
 *   آخرین فعالیت · رهن/اجاره · بازدید · تاریخ وضعیت · لینک""",
            """ *   دسته‌بندی (فروش/پیش فروش/رهن و اجاره/مشارکت در ساخت — نکته ۴) ·
 *   آخرین فعالیت · رهن/اجاره · بازدید · تاریخ وضعیت · لینک
 *   ⚠ DIR-CUST-LOG-002 (دستور مالک ۱۴۰۵/۰۹/۱۵): ستون «یادداشت» از فهرست حذف
 *   شد (فیلد ownerNote در API/اکسل دست‌نخورده ماند) · «اطلاعات» = آخرین ستون.""",
        ),
        (
            """                    {/* PN-045/فاز ۳ (شورا-ن۰۸۹) — ستون «اطلاعات»: نمایش فایل کامل دادهٔ هر کد
                        (سند رسمی + دادهٔ خام + متادیتا) — ماقبل آخر (غیرچسبنده — PN-047)
                        ⚠ قانون ساختاری (دستور مالک/گام اول-۳): «اطلاعات» و «یادداشت» همیشه دو ستون آخر می‌مانند —
                        هر ستون جدید در آینده باید «قبل از» ستون اطلاعات افزوده شود. */}
                    <TableHead className="w-24">اطلاعات</TableHead>
                    {/* PN-039 (گام ۴) — یادداشت مالک — آخرین ستون فهرست (دستور مالک)
                        PN-045/فاز ۲ — ستون چسبندهٔ چپ (RTL: آخرین ستون = چپ‌ترین) */}
                    <TableHead className="min-w-32 w-44 pn045-sticky-note">یادداشت</TableHead>""",
            """                    {/* PN-045/فاز ۳ (شورا-ن۰۸۹) — ستون «اطلاعات»: نمایش فایل کامل دادهٔ هر کد
                        (سند رسمی + دادهٔ خام + متادیتا) — آخرین ستون فهرست (غیرچسبنده — PN-047)
                        ⚠ قانون ساختاری: هر ستون جدید در آینده باید «قبل از» ستون اطلاعات افزوده شود.
                        DIR-CUST-LOG-002 (دستور مالک ۱۴۰۵/۰۹/۱۵): ستون «یادداشت» از هر دو فهرست حذف شد. */}
                    <TableHead className="w-24">اطلاعات</TableHead>""",
        ),
        (
            """                        {/* ۱۶ — PN-039 (گام ۴) — یادداشت مالک: آخرین ستون فهرست · قابل ویرایش inline
                            PN-045/فاز ۲ — سلول چسبندهٔ چپ (عرض ثابت w-44 = 176px — قانون ۱۱) */}
                        <TableCell className="whitespace-normal pn045-sticky-note" data-owner-note-column-cell={r.id}>
                          <OwnerNoteCell
                            id={r.id}
                            entity="property"
                            value={r.ownerNote}
                            onSaved={(note) => updateRowNote(r.id, note)}
                            onError={(msg) => toast({ title: "خطا در ذخیرهٔ یادداشت", description: msg, variant: "destructive" })}
                          />
                        </TableCell>
</TableRow>""",
            """</TableRow>""",
        ),
    ],
)

# ═══════════════ ۳) globals.css — بازنشسته‌کردن کلاس‌های چسبنده ═══════════════
CSS = "src/app/globals.css"

edit(
    CSS,
    [
        (
            """/* ═══════════════════════════════════════════════════════════════════════════
 * PN-045 · فاز ۲ (شورا-ن۰۸۹) — ستون چسبندهٔ «یادداشت»
 * + PN-047/گام دوم-۱ (دستور مالک ۱۴۰۵/۰۷/۲۹): «ستون اطلاعات از حالت ثابت
 *   خارج شود — فقط ستون یادداشت ثابت بماند و لاغیر»
 * ---------------------------------------------------------------------------
 * فقط ستون «یادداشت» (آخرین ستون فهرست‌های M1/M2) سنجاق چپ (RTL) می‌ماند.
 * قانون ۱۱ دستور: عرض ثابت px — نه درصد (sticky بدون عرض ثابت منطق ندارد).
 * RTL: آخرین ستون DOM در سمت چپ بصری قرار می‌گیرد →
 *   · یادداشت (آخرین ستون)  → sticky left: 0 (چپ‌ترین · تنها ستون ثابت)
 * پس‌زمینهٔ پوشاننده: --card (سازگار با dark mode) + حالت hover ردیف.
 * z-index: بدنه ۵ · سرستون ۲۰ (بالای thead چسبندهٔ z-10 — گوشهٔ تقاطع).
 * ⚠️ عرض ستون یادداشت = 176px (w-44) — اگر عوض شد، این عدد هم باید عوض شود.
 * ستون «اطلاعات» از PN-047 غیرچسبنده است (سند رسمی در modal باز می‌شود).
 * ═══════════════════════════════════════════════════════════════════════════ */
.pn045-sticky-note {
  position: sticky;
  left: 0;
  z-index: 5;
  background: var(--card);
}
/* گوشهٔ تقاطع (سرستونِ ستون چسبنده) — بالای همهٔ لایه‌ها */
thead .pn045-sticky-note {
  z-index: 20;
}
/* ردیف hover → پس‌زمینهٔ سلول چسبنده هم تغییر کند (پوشش کامل محتوا) */
tr:hover .pn045-sticky-note {
  background: var(--muted);
}

/* ═══════════════════════════════════════════════════════════════════════════
 * DIR-CUST-LOG-001 — ستون چسبندهٔ «ثبت» فهرست درخواست (M2)
 * ---------------------------------------------------------------------------
 * عین دستور مالک: ستون ثبت در هر چهار جهت اسکرول (بالا/پایین/چپ/راست) همیشه
 * قابل رؤیت بماند. الگوی همان ستون یادداشت است، با یک تفاوت:
 *   · یادداشت (آخرین ستون) → سنجاق چپ در 0px (چپ‌ترین)
 *   · ثبت (ماقبلِ اطلاعات) → سنجاق چپ در ۱۷۶px — دقیقاً مجاورِ لبهٔ راستِ ستون
 *     یادداشتِ سنجاق‌شده؛ دو ستون عملیاتی هر دو همیشه دیده می‌شوند.
 * سرستون چسبندهٔ عمودی از قانون جدول (thead sticky top-0 z-10) + z-20 گوشه.
 * ⚠️ عرض ستون ثبت = 144px (w-36) و ستون یادداشت = 176px (w-44) — ثابت‌اند؛
 * اگر عوض شوند، left-offset این بلوک هم باید عوض شود (قانون ۱۱ — عرض ثابت px).
 * ═══════════════════════════════════════════════════════════════════════════ */
.custlog-sticky-col {
  position: sticky;
  left: 176px; /* عرض ستون یادداشت (w-44) — مجاور ستون چسبندهٔ یادداشت */
  z-index: 5;
  background: var(--card);
}
thead .custlog-sticky-col {
  z-index: 20;
}
tr:hover .custlog-sticky-col {
  background: var(--muted);
}""",
            """/* ═══════════════════════════════════════════════════════════════════════════
 * DIR-CUST-LOG-002 (دستور مالک ۱۴۰۵/۰۹/۱۵) — پایان دوران ستون‌های چسبنده
 * ---------------------------------------------------------------------------
 * «یادداشت» از هر دو فهرست (M1/M2) حذف شد و «ثبت» به ستون عادی (غیرچسبنده)
 * مابین «قیمت» و «مناطق» در فهرست درخواست منتقل شد ⇒ کلاس‌های چسبندهٔ
 * pn045-sticky-note و custlog-sticky-col بازنشسته شدند (هیچ ستونی در فهرست‌های
 * M1/M2 دیگر sticky نیست — فقط thead عمودی از قانون جدول خود z-10 می‌ماند).
 * ═══════════════════════════════════════════════════════════════════════════ */""",
        ),
    ],
)

print("ALL COLUMN EDITS APPLIED")
