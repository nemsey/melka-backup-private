#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PN-083 — apply-all-edits.py — بازاعمال اتمی همهٔ ویرایش‌های فایل‌های ردیابی‌شده
--------------------------------------------------------------------------------
درس زندهٔ جلسه (reset-guard پلتفرم درخت را به git HEAD برمی‌گرداند):
بازاعمال ایدمپوتنت + کامیت فوری. هر ویرایش با لنگر دقیق و assert —
اجرای دوباره بی‌ضرر است (اگر اعمال شده، assert رد می‌شود و می‌پرد).
اجرا:  python3 scripts/pn083/apply-all-edits.py
سپس فوراً: git add -A && git commit && git push
"""
import sys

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


# ══════════ ۱) اسکیما — ایندکس‌های ترکیبی ══════════
edit("prisma/schema.prisma",
     "  @@index([meterage])",
     "  @@index([meterage])\n  // PN-083 (Hyper-Opt · ۱۴۰۵/۰۹/۱۷) — ایندکس ترکیبی مسیر داغ کاتالوگ M1:\n"
     "  // WHERE tenantId ORDER BY createdAt DESC, id ASC بدون TEMP B-TREE (سنجش: مرتب‌سازی ۲۹k ردیف حذف شد)\n"
     "  @@index([tenantId, createdAt(sort: Desc), id])",
     "schema M1 composite index")

edit("prisma/schema.prisma",
     "  @@index([buildingTypeName])",
     "  @@index([buildingTypeName])\n  // PN-083 (Hyper-Opt · ۱۴۰۵/۰۹/۱۷) — ایندکس ترکیبی مسیر داغ کاتالوگ M2:\n"
     "  // WHERE tenantId AND source ORDER BY createdAt DESC, id ASC بدون TEMP B-TREE\n"
     "  @@index([tenantId, source, createdAt(sort: Desc), id])",
     "schema M2 composite index")

# ══════════ ۲) db-optimize — پراگماها ══════════
edit("src/lib/db-optimize.ts",
     """const PRAGMAS: ReadonlyArray<{ sql: string; label: string }> = [
  { sql: "PRAGMA busy_timeout=10000", label: "busy_timeout=10000" },
  { sql: "PRAGMA cache_size=-20000", label: "cache_size=-20000 (20MB)" },
  { sql: "PRAGMA mmap_size=268435456", label: "mmap_size=268435456 (256MB)" },
  { sql: "PRAGMA synchronous=NORMAL", label: "synchronous=NORMAL" },
  { sql: "PRAGMA wal_autocheckpoint=1000", label: "wal_autocheckpoint=1000" },
];""",
     """const PRAGMAS: ReadonlyArray<{ sql: string; label: string }> = [
  { sql: "PRAGMA busy_timeout=10000", label: "busy_timeout=10000" },
  // PN-083 بند ۱-۱ — کش ۶۴MB (ارتفاع از ۲۰MB)
  { sql: "PRAGMA cache_size=-64000", label: "cache_size=-64000 (64MB)" },
  { sql: "PRAGMA mmap_size=268435456", label: "mmap_size=268435456 (256MB)" },
  // PN-083 بند ۱-۱ — مرتب‌سازی/گروه‌بندی در RAM
  { sql: "PRAGMA temp_store=MEMORY", label: "temp_store=MEMORY" },
  // خط قرمز PN-083 — synchronous=FULL (هم‌راستا با ensureDurabilityPragmas PN-050)
  { sql: "PRAGMA synchronous=FULL", label: "synchronous=FULL" },
  { sql: "PRAGMA wal_autocheckpoint=1000", label: "wal_autocheckpoint=1000" },
];""",
     "db-optimize PRAGMAS")

edit("src/lib/db-optimize.ts",
     " * PN-041-R (شورا-ن۰۶۸ · فاز ۴) — بهینه‌سازی SQLite در هر بوت",
     " * PN-041-R (شورا-ن۰۶۸ · فاز ۴) + PN-083 (Hyper-Optimization · ۱۴۰۵/۰۹/۱۷) — تیونینگ عمیق موتور",
     "db-optimize header")

# ══════════ ۳) instrumentation — کامنت بند ۱-پ ══════════
edit("src/instrumentation.ts",
     """  // ---------- ۱-پ) PN-041-R (شورا-ن۰۶۸ · فاز ۴): بهینه‌سازی SQLite در بوت ----------
  // چهار پراگمای مصوب (busy_timeout=10000 · cache_size=-20000 · mmap_size=256MB
  // · synchronous=NORMAL) + wal_autocheckpoint — روی اتصال یگانه در هر بوت.
  // شکست هرگز بوت را نمی‌شکند (بهترین-تلاش + شاهد لاگ).""",
     """  // ---------- ۱-پ) PN-041-R + PN-083 (Hyper-Opt): بهینه‌سازی SQLite در بوت ----------
  // پراگماهای تیون‌شده (busy_timeout=10000 · cache_size=-64000 · mmap_size=256MB
  // · temp_store=MEMORY · synchronous=FULL) + wal_autocheckpoint — روی اتصال یگانه در هر بوت.
  // PN-083 بند ۱-۱: کش ۶۴MB + مرتب‌سازی در RAM. خط قرمز: WAL/synchronous=FULL پابرجا.
  // شکست هرگز بوت را نمی‌شکند (بهترین-تلاش + شاهد لاگ).""",
     "instrumentation comment")

# ══════════ ۴) worker.ts — تیونینگ موتور روی اتصال Worker ══════════
edit("scripts/runtime/worker.ts",
     """  // ۲-پ) PN-050 · دستور ۵ — پراگماهای دوام: journal_mode=WAL(محلی)/DELETE(FUSE)
  // + synchronous=FULL + wal_autocheckpoint=100 (ایدمپوتنت — شکست بوت را نمی‌ایستاند)
  try {
    const { ensureDurabilityPragmas } = await import("@/lib/db");
    const pragmas = await ensureDurabilityPragmas(db);
    console.log(`[worker] ✓ PN-050 دوام دیسک: journal_mode=${pragmas.journalMode} · synchronous=FULL · wal_autocheckpoint=100`);""",
     """  // ۲-پ) PN-083 (Hyper-Opt · بند ۱-۱) — تیونینگ موتور SQLite روی اتصال Worker:
  // cache_size=-64000 (64MB) · mmap=256MB · temp_store=MEMORY · synchronous=FULL (خط قرمز)
  // + دوام PN-050: journal_mode=WAL(محلی)/DELETE(FUSE) + wal_autocheckpoint=100
  try {
    const { optimizeSqliteOnBoot } = await import("@/lib/db-optimize");
    const opt = await optimizeSqliteOnBoot(db);
    console.log(`[worker] ✓ PN-083 تیونینگ موتور: ${opt.applied.join(" · ")}`);
    const { ensureDurabilityPragmas } = await import("@/lib/db");
    const pragmas = await ensureDurabilityPragmas(db);
    console.log(`[worker] ✓ PN-050 دوام دیسک: journal_mode=${pragmas.journalMode} · synchronous=FULL · wal_autocheckpoint=100`);""",
     "worker boot pragmas")

# ══════════ ۵) interfaces — CatalogProjection ══════════
edit("src/core/repositories/interfaces/bulk-write.repository.ts",
     "export interface ArmListingCatalogFilter {",
     """/**
 * PN-083 (بند ۱-۳ · دستور مالک ۱۴۰۵/۰۹/۱۷) — پرتابل سبک کاتالوگ‌ها:
 *  «ui» = فقط ستون‌های نمایش‌یافته در جدول فهرست (مسیر روت‌های M1/M2)؛
 *  «full» = تمام ستون‌ها (پیش‌فرض — اکسل/ایجنت/تست‌ها دست‌نخورده).
 */
export type CatalogProjection = "ui" | "full";

export interface ArmListingCatalogFilter {""",
     "bulk-write CatalogProjection type")

edit("src/core/repositories/interfaces/bulk-write.repository.ts",
     "  listArmCatalog(filter: ArmListingCatalogFilter, limit: number): Promise<{ rows: ArmListingCatalogRow[]; total: number }>;",
     "  listArmCatalog(filter: ArmListingCatalogFilter, limit: number, projection?: CatalogProjection): Promise<{ rows: ArmListingCatalogRow[]; total: number }>;",
     "bulk-write listArmCatalog signature")

edit("src/core/repositories/interfaces/request.repository.ts",
     "  listArmCatalog(filter: ArmRequestCatalogFilter, limit: number): Promise<{ rows: ArmRequestCatalogRow[]; total: number }>;",
     "  listArmCatalog(filter: ArmRequestCatalogFilter, limit: number, projection?: CatalogProjection): Promise<{ rows: ArmRequestCatalogRow[]; total: number }>;",
     "request interface signature")

edit("src/core/repositories/interfaces/request.repository.ts",
     """import type {
  ArmRequestBulkRow,
  ArmRequestCatalogFilter,
  ArmRequestCatalogRow,
  BulkUpsertOptions,
  BulkWriteStats,
  EnrichmentCounts,
  PendingEnrichmentRow,""",
     """import type {
  ArmRequestBulkRow,
  ArmRequestCatalogFilter,
  ArmRequestCatalogRow,
  BulkUpsertOptions,
  BulkWriteStats,
  CatalogProjection,
  EnrichmentCounts,
  PendingEnrichmentRow,""",
     "request interface import")

# index.ts re-export (الگوی export type موجود)
with open("src/core/repositories/interfaces/index.ts", encoding="utf-8") as f:
    idx_src = f.read()
if "CatalogProjection" not in idx_src:
    import re
    m = re.search(r'export type \{([^}]*)\} from "\./bulk-write\.repository";', idx_src, re.S)
    if m:
        idx_src = idx_src.replace(m.group(0),
            'export type {' + m.group(1).rstrip() + '\n  CatalogProjection,\n} from "./bulk-write.repository";', 1)
        with open("src/core/repositories/interfaces/index.ts", "w", encoding="utf-8") as f:
            f.write(idx_src)
        EDITS_DONE.append("interfaces index re-export")
    else:
        EDITS_SKIPPED.append("interfaces index re-export (pattern not found)")

# ══════════ ۶) property.repository.ts ══════════
edit("src/core/repositories/prisma/property.repository.ts",
     """import type {
  ArmListingCatalogFilter,
  ArmListingCatalogRow,
  EnrichmentCounts,
  PendingEnrichmentRow,
  PropertyBulkInput,
  PropertyRecordRepository,
} from "../interfaces";""",
     """import type {
  ArmListingCatalogFilter,
  ArmListingCatalogRow,
  CatalogProjection,
  EnrichmentCounts,
  PendingEnrichmentRow,
  PropertyBulkInput,
  PropertyRecordRepository,
} from "../interfaces";""",
     "prop repo import")

edit("src/core/repositories/prisma/property.repository.ts",
     "const LIST_SCAN_CAP = 40_000;",
     """const LIST_SCAN_CAP = 40_000;

/** PN-083 (بند ۱-۳) — ستون‌های مردهٔ نمایش در نمای «ui» واکشی نمی‌شوند (سنجش rg زنده = صفر استفاده) */
const M1_UI_DROP_COLUMNS: ReadonlySet<string> = new Set([
  "imageCount", "addedToDivar", "addedToInsta", "isReposted", "isTarget",
  "armBranchTitle", "stateName", "cityName", "ownerNote", "updatedAt", "extractedAt",
]);

/** ستون‌های کوئری خام نمای کامل (پیش‌فرض — عین رفتار قبل) */
const M1_FULL_COLS =
  "id,propertyCode,title,status,ownerName,rawOwnerName,ownerMobile,price,pricePerMeter,tradeTypeName,propertyTypeName,meterage,rooms,floor,buildYear,address,areaName,lineName,extractedAt,createdAt,updatedAt,isRental,depositPrice,rentPrice,viewCount,imageCount,addedToDivar,addedToInsta,isReposted,isTarget,armBranchTitle,stateName,cityName,publicUrl,statusDate,ownerNote";

/** ستون‌های کوئری خام نمای ui — همان فهرست منهای ستون‌های مردهٔ نمایش */
const M1_UI_COLS = M1_FULL_COLS.split(",")
  .filter((c) => !M1_UI_DROP_COLUMNS.has(c))
  .join(",");""",
     "prop repo column sets")

edit("src/core/repositories/prisma/property.repository.ts",
     """  async listArmCatalog(
    filter: ArmListingCatalogFilter,
    limit: number
  ): Promise<{ rows: ArmListingCatalogRow[]; total: number }> {""",
     """  async listArmCatalog(
    filter: ArmListingCatalogFilter,
    limit: number,
    /** PN-083 (بند ۱-۳) — «ui» = فقط ستون‌های فهرست (روت M1) · «full» = همه (پیش‌فرض: اکسل/ایجنت) */
    projection: CatalogProjection = "full"
  ): Promise<{ rows: ArmListingCatalogRow[]; total: number }> {""",
     "prop repo signature")

edit("src/core/repositories/prisma/property.repository.ts",
     """    const records: ArmCatalogRecord[] = fastEligible
      ? await this.fetchArmCatalogRaw(String(where.tenantId ?? "melk-tabriz"), fetchTake)
      : await this.client.propertyRecord.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: fetchTake,
      select: {
        id: true,
        propertyCode: true,
        title: true,
        status: true,
        ownerName: true,
        rawOwnerName: true,
        ownerMobile: true,
        price: true,
        pricePerMeter: true,
        tradeTypeName: true,
        propertyTypeName: true,
        meterage: true,
        rooms: true,
        floor: true,
        buildYear: true,
        address: true,
        areaName: true,
        lineName: true,
        extractedAt: true,
        createdAt: true,
        updatedAt: true,
        // PN-002 گام ۱ — ستون‌های تازه
        isRental: true,
        depositPrice: true,
        rentPrice: true,
        viewCount: true,
        imageCount: true,
        addedToDivar: true,
        addedToInsta: true,
        isReposted: true,
        isTarget: true,
        armBranchTitle: true,
        stateName: true,
        cityName: true,
        publicUrl: true,
        statusDate: true,
        // PN-039 (گام ۴) — یادداشت مالک (فقط از مسیر PATCH مالک نوشته می‌شود)
        ownerNote: true,
      },
    });""",
     """    const records: ArmCatalogRecord[] = fastEligible
      ? await this.fetchArmCatalogRaw(String(where.tenantId ?? "melk-tabriz"), fetchTake, projection)
      : await this.client.propertyRecord.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: fetchTake,
      select: this.armCatalogSelect(projection),
    });""",
     "prop repo records dispatch")

edit("src/core/repositories/prisma/property.repository.ts",
     """  /** PN-082 (فاز ۴-۲) — خواندن خام کاتالوگ: عین select قبلی با $queryRawUnsafe.
   *  Prisma برای هر ۲۹k ردیف شیء typed می‌سازد (~۱٫۳s)؛ موتور خام SQLite همین
   *  خواندن را در ~۰٫۶s انجام می‌دهد. انواع احیا می‌شوند: تاریخ epoch-ms → Date ·
   *  بولین 0/1 → boolean — خروجی از نظر نوع عین findMany قبلی است. */
  private async fetchArmCatalogRaw(tenantId: string, take: number): Promise<ArmCatalogRecord[]> {
    const cols =
      "id,propertyCode,title,status,ownerName,rawOwnerName,ownerMobile,price,pricePerMeter,tradeTypeName,propertyTypeName,meterage,rooms,floor,buildYear,address,areaName,lineName,extractedAt,createdAt,updatedAt,isRental,depositPrice,rentPrice,viewCount,imageCount,addedToDivar,addedToInsta,isReposted,isTarget,armBranchTitle,stateName,cityName,publicUrl,statusDate,ownerNote";
    const raw = (await this.client.$queryRawUnsafe(
      `SELECT ${cols} FROM PropertyRecord WHERE tenantId = ? ORDER BY createdAt DESC, id ASC LIMIT ?`,
      tenantId,
      take,
    )) as Array<Record<string, unknown>>;""",
     """  /** PN-083 (بند ۱-۳) — select پراگماتیک: نمای «ui» ستون‌های مردهٔ نمایش را واکشی نمی‌کند.
   *  نگاشت ردیف‌ها همان می‌ماند — فیلد غایب = undefined = در JSON حذف می‌شود. */
  private armCatalogSelect(projection: CatalogProjection): Prisma.PropertyRecordSelect {
    const select: Prisma.PropertyRecordSelect = {
      id: true,
      propertyCode: true,
      title: true,
      status: true,
      ownerName: true,
      rawOwnerName: true,
      ownerMobile: true,
      price: true,
      pricePerMeter: true,
      tradeTypeName: true,
      propertyTypeName: true,
      meterage: true,
      rooms: true,
      floor: true,
      buildYear: true,
      address: true,
      areaName: true,
      lineName: true,
      extractedAt: true,
      createdAt: true,
      updatedAt: true,
      // PN-002 گام ۱ — ستون‌های تازه
      isRental: true,
      depositPrice: true,
      rentPrice: true,
      viewCount: true,
      imageCount: true,
      addedToDivar: true,
      addedToInsta: true,
      isReposted: true,
      isTarget: true,
      armBranchTitle: true,
      stateName: true,
      cityName: true,
      publicUrl: true,
      statusDate: true,
      // PN-039 (گام ۴) — یادداشت مالک (فقط از مسیر PATCH مالک نوشته می‌شود)
      ownerNote: true,
    };
    if (projection === "full") return select;
    for (const col of M1_UI_DROP_COLUMNS) delete (select as Record<string, unknown>)[col];
    return select;
  }

  /** PN-082 (فاز ۴-۲) — خواندن خام کاتالوگ: عین select قبلی با $queryRawUnsafe.
   *  Prisma برای هر ۲۹k ردیف شیء typed می‌سازد (~۱٫۳s)؛ موتور خام SQLite همین
   *  خواندن را در ~۰٫۶s انجام می‌دهد. انواع احیا می‌شوند: تاریخ epoch-ms → Date ·
   *  بولین 0/1 → boolean — خروجی از نظر نوع عین findMany قبلی است.
   *  PN-083 (بند ۱-۳): projection="ui" ستون‌های مردهٔ نمایش را از خود SQL حذف می‌کند. */
  private async fetchArmCatalogRaw(tenantId: string, take: number, projection: CatalogProjection = "full"): Promise<ArmCatalogRecord[]> {
    const cols = projection === "ui" ? M1_UI_COLS : M1_FULL_COLS;
    const raw = (await this.client.$queryRawUnsafe(
      `SELECT ${cols} FROM PropertyRecord WHERE tenantId = ? ORDER BY createdAt DESC, id ASC LIMIT ?`,
      tenantId,
      take,
    )) as Array<Record<string, unknown>>;""",
     "prop repo select helper + raw")

# گاردهای احیای انواع (تاریخ/بولین) — ستون غایب بازنشانی نمی‌شود
edit("src/core/repositories/prisma/property.repository.ts",
     """    for (const r of raw) {
      for (const c of ["extractedAt", "createdAt", "updatedAt", "statusDate"] as const) {
        const v = r[c];
        if (typeof v === "number") r[c] = new Date(v);
        else if (v instanceof Date) continue;
        else r[c] = null;
      }""",
     """    for (const r of raw) {
      for (const c of ["extractedAt", "createdAt", "updatedAt", "statusDate"] as const) {
        if (!(c in r)) continue; // PN-083 بند ۱-۳ — ستون غایب (نمای ui) بازنشانی نمی‌شود
        const v = r[c];
        if (typeof v === "number") r[c] = new Date(v);
        else if (v instanceof Date) continue;
        else r[c] = null;
      }""",
     "prop repo date revival guard")

edit("src/core/repositories/prisma/property.repository.ts",
     """      for (const c of ["isRental", "addedToDivar", "addedToInsta", "isReposted", "isTarget"] as const) {
        const v = r[c];
        r[c] = v === 0 ? false : v === 1 ? true : null;
      }""",
     """      for (const c of ["isRental", "addedToDivar", "addedToInsta", "isReposted", "isTarget"] as const) {
        if (!(c in r)) continue; // PN-083 بند ۱-۳ — ستون غایب (نمای ui) بازنشانی نمی‌شود
        const v = r[c];
        r[c] = v === 0 ? false : v === 1 ? true : null;
      }""",
     "prop repo boolean revival guard")

print("STAGE 1 OK:", len(EDITS_DONE), "edits")
print("SKIPPED (already applied):", EDITS_SKIPPED)
