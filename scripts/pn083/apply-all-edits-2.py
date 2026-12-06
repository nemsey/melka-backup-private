#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PN-083 — apply-all-edits stage 2: repositories M2 + routes + cache + compressed + export + SSE wiring"""
import sys
sys.path.insert(0, "/home/z/my-project/scripts/pn083")

EDITS_DONE = []
EDITS_SKIPPED = []


def edit(path, old, new, label, count=1):
    with open(path, encoding="utf-8") as f:
        src = f.read()
    if new in src and old not in src:
        EDITS_SKIPPED.append(label)
        return
    if old not in src:
        raise AssertionError(f"ANCHOR NOT FOUND for [{label}] in {path}")
    src = src.replace(old, new, count)
    with open(path, "w", encoding="utf-8") as f:
        f.write(src)
    EDITS_DONE.append(label)


# ══════════ request.repository.ts ══════════
edit("src/core/repositories/prisma/request.repository.ts",
     "const LIST_SCAN_CAP = 40_000;",
     """const LIST_SCAN_CAP = 40_000;

/** PN-083 (بند ۱-۳ · ۱۴۰۵/۰۹/۱۷) — ستون‌های مردهٔ نمایش M2 (سنجش rg زنده = صفر استفاده) */
const M2_UI_DROP_COLUMNS: ReadonlySet<string> = new Set([
  "stateName", "cityName", "platform", "customerDescription", "ownerNote",
  "deposit", "confirmSms", "notifyMe", "changeable", "armBranchTitle",
  "depositBudget", "rentBudget", "userPaymentMethodName", "userSeriousityName",
  "luxury", "occasion", "updatedAt", "extractedAt",
]);

/** ستون‌های کوئری خام نمای کامل (پیش‌فرض — عین رفتار قبل) */
const M2_FULL_COLS =
  "id,requestCode,title,status,actorName,customerName,rawCustomerName,customerMobile,areaNamesJson,json_array_length(lineNamesJson) AS lineCount,tradeTypeName,userPaymentMethodName,userSeriousityName,urgent,luxury,changeable,propertyTypeName,buildingTypeName,priceFrom,priceTo,depositBudget,rentBudget,extractedAt,createdAt,updatedAt,spaceFrom,spaceTo,roomsFrom,roomsTo,floorFrom,floorTo,buildYearFrom,buildYearTo,sanadNames,constructTypeNames,sideNames,occasion,deposit,confirmSms,notifyMe,changeWithNames,armBranchTitle,stateName,cityName,platform,customerDescription,ownerNote";

/** ستون‌های کوئری خام نمای ui — همان فهرست منهای ستون‌های مردهٔ نمایش (عین منطق M1) */
const M2_UI_COLS = M2_FULL_COLS.split(",")
  .filter((c) => {
    const bare = c.trim().split(" ")[0]; // "json_array_length(...) AS lineCount" → json_array_length
    return !M2_UI_DROP_COLUMNS.has(bare) && !M2_UI_DROP_COLUMNS.has(c.trim());
  })
  .join(",");""",
     "req repo column sets")

edit("src/core/repositories/prisma/request.repository.ts",
     """  async listArmCatalog(
    filter: ArmRequestCatalogFilter,
    limit: number
  ): Promise<{ rows: ArmRequestCatalogRow[]; total: number }> {""",
     """  async listArmCatalog(
    filter: ArmRequestCatalogFilter,
    limit: number,
    /** PN-083 (بند ۱-۳) — «ui» = فقط ستون‌های فهرست (روت M2) · «full» = همه (پیش‌فرض: اکسل/ایجنت) */
    projection: CatalogProjection = "full"
  ): Promise<{ rows: ArmRequestCatalogRow[]; total: number }> {""",
     "req repo signature")

edit("src/core/repositories/prisma/request.repository.ts",
     """    const records: ArmRequestCatalogRecord[] = fastEligible
      ? await this.fetchArmCatalogRaw(String(where.tenantId ?? "melk-tabriz"), fetchTake)
      : await this.client.requestRecord.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: fetchTake,
      select: {
        id: true,
        requestCode: true,
        title: true,
        status: true,
        actorName: true,
        customerName: true,
        rawCustomerName: true,
        customerMobile: true,
        areaNamesJson: true,
        lineNamesJson: true,
        tradeTypeName: true,
        userPaymentMethodName: true,
        userSeriousityName: true,
        urgent: true,
        luxury: true,
        changeable: true,
        propertyTypeName: true,
        buildingTypeName: true,
        priceFrom: true,
        priceTo: true,
        // PN-046/گام اول-۱ — بودجهٔ رهن/اجارهٔ ملکتون (افزودنی §۱۴)
        depositBudget: true,
        rentBudget: true,
        extractedAt: true,
        createdAt: true,
        updatedAt: true,
        // PN-002 گام ۲ — ستون‌های تازه
        spaceFrom: true,
        spaceTo: true,
        roomsFrom: true,
        roomsTo: true,
        floorFrom: true,
        floorTo: true,
        buildYearFrom: true,
        buildYearTo: true,
        sanadNames: true,
        constructTypeNames: true,
        sideNames: true,
        occasion: true,
        deposit: true,
        confirmSms: true,
        notifyMe: true,
        changeWithNames: true,
        armBranchTitle: true,
        stateName: true,
        cityName: true,
        platform: true,
        customerDescription: true,
        // PN-039 (گام ۴) — یادداشت مالک (فقط از مسیر PATCH مالک نوشته می‌شود)
        ownerNote: true,
      },
    });""",
     """    const records: ArmRequestCatalogRecord[] = fastEligible
      ? await this.fetchArmCatalogRaw(String(where.tenantId ?? "melk-tabriz"), fetchTake, projection)
      : await this.client.requestRecord.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: fetchTake,
      select: this.armCatalogSelect(projection),
    });""",
     "req repo records dispatch")

edit("src/core/repositories/prisma/request.repository.ts",
     """  /** PN-082 (فاز ۴-۲) — خواندن خام کاتالوگ درخواست‌ها با $queryRawUnsafe.
   *  عین ستون‌های select قبلی + json_array_length(lineNamesJson) AS lineCount
   *  (شمارش محله در سرعت C — بدون parse JS و بدون فرستادن آرایهٔ ۱۲KB روی سیم).
   *  نکتهٔ وزن: آرایهٔ lineNames در پاسخ کامل ۶۱٫۷MB از ۱۴۶MB بود (۴۲٪) در حالی که
   *  UI هرگز آن را رندر نمی‌کرد — شاهد سنجش: scripts/pn082/db-profile.py. */
  private async fetchArmCatalogRaw(tenantId: string, take: number): Promise<ArmRequestCatalogRecord[]> {
    const cols =
      "id,requestCode,title,status,actorName,customerName,rawCustomerName,customerMobile,areaNamesJson,json_array_length(lineNamesJson) AS lineCount,tradeTypeName,userPaymentMethodName,userSeriousityName,urgent,luxury,changeable,propertyTypeName,buildingTypeName,priceFrom,priceTo,depositBudget,rentBudget,extractedAt,createdAt,updatedAt,spaceFrom,spaceTo,roomsFrom,roomsTo,floorFrom,floorTo,buildYearFrom,buildYearTo,sanadNames,constructTypeNames,sideNames,occasion,deposit,confirmSms,notifyMe,changeWithNames,armBranchTitle,stateName,cityName,platform,customerDescription,ownerNote";
    const raw = (await this.client.$queryRawUnsafe(
      `SELECT ${cols} FROM RequestRecord WHERE tenantId = ? AND source = 'arm' ORDER BY createdAt DESC, id ASC LIMIT ?`,
      tenantId,
      take,
    )) as Array<Record<string, unknown>>;""",
     """  /** PN-083 (بند ۱-۳) — select پراگماتیک: نمای «ui» ستون‌های مردهٔ نمایش را واکشی نمی‌کند. */
  private armCatalogSelect(projection: CatalogProjection): Prisma.RequestRecordSelect {
    const select: Prisma.RequestRecordSelect = {
      id: true,
      requestCode: true,
      title: true,
      status: true,
      actorName: true,
      customerName: true,
      rawCustomerName: true,
      customerMobile: true,
      areaNamesJson: true,
      lineNamesJson: true,
      tradeTypeName: true,
      userPaymentMethodName: true,
      userSeriousityName: true,
      urgent: true,
      luxury: true,
      changeable: true,
      propertyTypeName: true,
      buildingTypeName: true,
      priceFrom: true,
      priceTo: true,
      // PN-046/گام اول-۱ — بودجهٔ رهن/اجارهٔ ملکتون (افزودنی §۱۴)
      depositBudget: true,
      rentBudget: true,
      extractedAt: true,
      createdAt: true,
      updatedAt: true,
      // PN-002 گام ۲ — ستون‌های تازه
      spaceFrom: true,
      spaceTo: true,
      roomsFrom: true,
      roomsTo: true,
      floorFrom: true,
      floorTo: true,
      buildYearFrom: true,
      buildYearTo: true,
      sanadNames: true,
      constructTypeNames: true,
      sideNames: true,
      occasion: true,
      deposit: true,
      confirmSms: true,
      notifyMe: true,
      changeWithNames: true,
      armBranchTitle: true,
      stateName: true,
      cityName: true,
      platform: true,
      customerDescription: true,
      // PN-039 (گام ۴) — یادداشت مالک (فقط از مسیر PATCH مالک نوشته می‌شود)
      ownerNote: true,
    };
    if (projection === "full") return select;
    for (const col of M2_UI_DROP_COLUMNS) delete (select as Record<string, unknown>)[col];
    return select;
  }

  /** PN-082 (فاز ۴-۲) — خواندن خام کاتالوگ درخواست‌ها با $queryRawUnsafe.
   *  عین ستون‌های select قبلی + json_array_length(lineNamesJson) AS lineCount
   *  (شمارش محله در سرعت C — بدون parse JS و بدون فرستادن آرایهٔ ۱۲KB روی سیم).
   *  نکتهٔ وزن: آرایهٔ lineNames در پاسخ کامل ۶۱٫۷MB از ۱۴۶MB بود (۴۲٪) در حالی که
   *  UI هرگز آن را رندر نمی‌کرد — شاهد سنجش: scripts/pn082/db-profile.py.
   *  PN-083 (بند ۱-۳): projection="ui" ستون‌های مردهٔ نمایش را از خود SQL حذف می‌کند. */
  private async fetchArmCatalogRaw(tenantId: string, take: number, projection: CatalogProjection = "full"): Promise<ArmRequestCatalogRecord[]> {
    // نمای ui: ستون‌های مردهٔ نمایش از خود SQL حذف می‌شوند
    const cols = projection === "ui" ? M2_UI_COLS : M2_FULL_COLS;
    const raw = (await this.client.$queryRawUnsafe(
      `SELECT ${cols} FROM RequestRecord WHERE tenantId = ? AND source = 'arm' ORDER BY createdAt DESC, id ASC LIMIT ?`,
      tenantId,
      take,
    )) as Array<Record<string, unknown>>;""",
     "req repo select helper + raw")

edit("src/core/repositories/prisma/request.repository.ts",
     """    for (const r of raw) {
      for (const c of ["extractedAt", "createdAt", "updatedAt"] as const) {
        const v = r[c];
        if (typeof v === "number") r[c] = new Date(v);
        else if (v instanceof Date) continue;
        else r[c] = null;
      }""",
     """    for (const r of raw) {
      for (const c of ["extractedAt", "createdAt", "updatedAt"] as const) {
        if (!(c in r)) continue; // PN-083 بند ۱-۳ — ستون غایب (نمای ui) بازنشانی نمی‌شود
        const v = r[c];
        if (typeof v === "number") r[c] = new Date(v);
        else if (v instanceof Date) continue;
        else r[c] = null;
      }""",
     "req repo date revival guard")

edit("src/core/repositories/prisma/request.repository.ts",
     """      for (const c of ["urgent", "luxury", "changeable", "occasion", "deposit", "confirmSms", "notifyMe"] as const) {
        const v = r[c];
        r[c] = v === 0 ? false : v === 1 ? true : null;
      }""",
     """      for (const c of ["urgent", "luxury", "changeable", "occasion", "deposit", "confirmSms", "notifyMe"] as const) {
        if (!(c in r)) continue; // PN-083 بند ۱-۳ — ستون غایب (نمای ui) بازنشانی نمی‌شود
        const v = r[c];
        r[c] = v === 0 ? false : v === 1 ? true : null;
      }""",
     "req repo boolean revival guard")

# import CatalogProjection برای req repo
import re
with open("src/core/repositories/prisma/request.repository.ts", encoding="utf-8") as f:
    src = f.read()
m = re.search(r'import type \{([^}]*)\} from "\.\./interfaces";', src, re.S)
if m and "CatalogProjection" not in m.group(1):
    src = src.replace(m.group(0), 'import type {' + m.group(1).rstrip() + '\n  CatalogProjection,\n} from "../interfaces";', 1)
    with open("src/core/repositories/prisma/request.repository.ts", "w", encoding="utf-8") as f:
        f.write(src)
    EDITS_DONE.append("req repo import CatalogProjection")

# ══════════ M1/M2 routes — projection ui + cachedKpiServer ══════════
for p, name in [("src/app/api/crm/arm-catalog/listings/route.ts", "listings"),
                ("src/app/api/crm/arm-catalog/requests/route.ts", "requests")]:
    edit(p,
         'import { cachedKpi, stableFilterKey } from "@/lib/http/kpi-cache";',
         'import { cachedKpi, cachedKpiServer, stableFilterKey } from "@/lib/http/kpi-cache";',
         f"{name} kpi import")
    edit(p,
         'const { rows, total } = await repo.listArmCatalog(catalogFilter, limit);',
         '// PN-083 (بند ۱-۳) — نمای ui: فقط ستون‌های نمایش‌یافته در جدول فهرست (پاسخ سبک‌تر)\n'
         '    const { rows, total } = await repo.listArmCatalog(catalogFilter, limit, "ui");',
         f"{name} projection ui")
    edit(p,
         f'const trueTotal = await cachedKpi(',
         f'const trueTotal = await cachedKpiServer(',
         f"{name} trueTotal cachedKpiServer")

print("STAGE 2 OK:", len(EDITS_DONE), "edits")
print("SKIPPED:", EDITS_SKIPPED)
