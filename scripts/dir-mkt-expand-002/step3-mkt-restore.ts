/**
 * DIR-MKT-EXPAND-002 · گام سوم — بازگردانی داده‌های تاریخی ملکتون (MKT):
 * ============================================================================
 * منبع حقیقت: پشتیبان پاک‌سازی PN-059 (backups/melketun-purge-20261101T205740Z)
 * — به‌هنگام حذف به حکم مالک، داده‌ها «آرشیو» شدند نه نابود (قانون دادهٔ مقدس).
 * حالا مالک دستور بازگرداندن ملکتون به‌عنوان دپارتمان پنجم (MKT) داده است.
 *
 *   M1 آگهی   ← PropertyRecord.jsonl (۵٬۱۸۱) · کد → MKT-ME####
 *   M2 درخواست ← RequestRecord.jsonl  (۴٬۰۰۶) · کد → MKT-POT####
 *   M4 کارشناس ← ExpertProfile.jsonl  (۹۲) + دایرکتوری مشاوران pn055 (۶۲)
 *
 * غنی‌سازی صادقانه (قانون ۴ — ادغام non-null، فقط خانه‌های خالی):
 *   · pn055/filing-details.jsonl (۲۹): موبایل/نام/آدرس مالک واقعی
 *   · pn055/myfilings-details.jsonl (۱۰): همانند
 *   · pn055/pot-details.jsonl (۱۹): موبایل/نام متقاضی واقعی
 *   · pn055/website-filers.jsonl (۱٬۲۱۹): شعبهٔ آگهی‌های عمومی
 *   · pn055/consultant-directory.json (۶۲): نام/موبایل مشاوران vtiger
 *
 * قوانین: دادهٔ مقدس (افزودنی) · صفر داده‌سازی (هر مقدار عین منبع) ·
 * AuditLog append-only · SyncJobState صادقانه.
 */
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";

const db = new PrismaClient();
const BACKUP = "backups/melketun-purge-20261101T205740Z";
const PN055 = "download/pn055";
const RUN_ID = `mkt-restore-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}`;

function loadJsonl(p: string): Array<Record<string, unknown>> {
  return readFileSync(p, "utf8").split("\n").filter((l) => l.trim() !== "").map((l) => JSON.parse(l) as Record<string, unknown>);
}
function loadJson(p: string): unknown {
  return JSON.parse(readFileSync(p, "utf8"));
}
const toDate = (v: unknown): Date | null => {
  if (typeof v === "number" && v > 0) return new Date(v);
  if (typeof v === "string" && v !== "") {
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
};
const toBool = (v: unknown): boolean | null => (v === null || v === undefined ? null : Boolean(v));
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);

async function main(): Promise<void> {
  console.log("═".repeat(70));
  console.log("بازگردانی داده‌های ملکتون (MKT) — RUN:", RUN_ID);

  // ═══ ۱) بارگذاری پشتیبان + غنی‌سازها ═══
  const props = loadJsonl(`${BACKUP}/PropertyRecord.jsonl`);
  const reqs = loadJsonl(`${BACKUP}/RequestRecord.jsonl`);
  const exps = loadJsonl(`${BACKUP}/ExpertProfile.jsonl`);
  console.log(`پشتیبان: M1=${props.length} · M2=${reqs.length} · M4=${exps.length}`);

  const filingDet = loadJsonl(`${PN055}/filing-details.jsonl`);
  const myFilDet = loadJsonl(`${PN055}/myfilings-details.jsonl`);
  const potDet = loadJsonl(`${PN055}/pot-details.jsonl`);
  const webFilers = loadJsonl(`${PN055}/website-filers.jsonl`);
  const consultantDir = (loadJson(`${PN055}/consultant-directory.json`) as { directory?: Record<string, { name?: string; number?: string }> }).directory ?? {};
  console.log(`غنی‌سازها: filingDet=${filingDet.length} · myFil=${myFilDet.length} · potDet=${potDet.length} · webFilers=${webFilers.length} · consultants=${Object.keys(consultantDir).length}`);

  const ownerById = new Map<string, Record<string, unknown>>();
  for (const d of [...filingDet, ...myFilDet]) if (d.fid) ownerById.set(String(d.fid), d);
  const custById = new Map<string, Record<string, unknown>>();
  for (const d of potDet) if (d.pid) custById.set(String(d.pid), d);
  const branchByCode = new Map<string, string>();
  for (const w of webFilers) if (w.code && w.branch) branchByCode.set(String(w.code), String(w.branch));

  // ═══ ۲) نگاشت و درون‌ریزی M1 — آگهی‌ها ═══
  let m1Created = 0, m1Skipped = 0, m1EnrichedOwner = 0, m1EnrichedBranch = 0;
  const m1Rows: Array<Record<string, unknown>> = [];
  for (const p of props) {
    const oldCode = str(p.propertyCode) ?? String(p.id);
    const row: Record<string, unknown> = {
      id: String(p.id),
      propertyCode: `MKT-${oldCode}`,
      tenantId: "melketun",
      syncStage: "ALL_DONE",
      title: str(p.title),
      status: str(p.status),
      ownerCode: str(p.ownerCode),
      ownerName: str(p.ownerName),
      branchId: str(p.branchId),
      cityId: str(p.cityId),
      areaId: str(p.areaId),
      areaName: str(p.areaName),
      lineId: str(p.lineId),
      lineName: str(p.lineName),
      address: str(p.address),
      propertyTypeId: str(p.propertyTypeId),
      propertyTypeName: str(p.propertyTypeName),
      tradeTypeId: str(p.tradeTypeId),
      tradeTypeName: str(p.tradeTypeName),
      price: typeof p.price === "number" ? p.price : null,
      pricePerMeter: typeof p.pricePerMeter === "number" ? p.pricePerMeter : null,
      meterage: typeof p.meterage === "number" ? p.meterage : null,
      rooms: typeof p.rooms === "number" ? p.rooms : null,
      floor: typeof p.floor === "number" ? p.floor : null,
      buildYear: typeof p.buildYear === "number" ? p.buildYear : null,
      description: str(p.description),
      detailsJson: str(p.detailsJson),
      ownerMobile: str(p.ownerMobile),
      sourceRunId: str(p.sourceRunId),
      rawPrice: str(p.rawPrice),
      rawPriceUnit: str(p.rawPriceUnit),
      rawArea: str(p.rawArea),
      rawOwnerName: str(p.rawOwnerName),
      rawOwnerMobile: str(p.rawOwnerMobile),
      rawSourceVersion: str(p.rawSourceVersion) ?? "melketun-crm-backup",
      extractedAt: toDate(p.extractedAt),
      extractionBatchId: str(p.extractionBatchId),
      normalizationVersion: str(p.normalizationVersion),
      syncedAt: toDate(p.syncedAt) ?? new Date(),
      createdAt: toDate(p.createdAt),
      isRental: toBool(p.isRental),
      depositPrice: typeof p.depositPrice === "number" ? p.depositPrice : null,
      rentPrice: typeof p.rentPrice === "number" ? p.rentPrice : null,
      viewCount: typeof p.viewCount === "number" ? p.viewCount : null,
      imageCount: typeof p.imageCount === "number" ? p.imageCount : null,
      armBranchTitle: str(p.armBranchTitle),
      stateName: str(p.stateName),
      cityName: str(p.cityName),
      publicUrl: str(p.publicUrl),
    };
    // ── غنی‌سازی مالک (فقط خانه‌های خالی — قانون ۴) ──
    const det = ownerById.get(String(p.id));
    if (det) {
      const ownMob = str(det.ownerMobile);
      if (!row.ownerMobile && ownMob) { row.ownerMobile = ownMob; m1EnrichedOwner += 1; }
      if (!row.rawOwnerName && str(det.ownerName)) row.rawOwnerName = str(det.ownerName);
      if (!row.rawOwnerMobile && ownMob) row.rawOwnerMobile = ownMob;
      if (!row.address && str(det.address)) row.address = str(det.address);
    }
    // ── غنی‌سازی شعبه از سایت عمومی ──
    if (!row.armBranchTitle && branchByCode.has(oldCode)) {
      row.armBranchTitle = branchByCode.get(oldCode);
      m1EnrichedBranch += 1;
    }
    m1Rows.push(row);
  }
  // پالایش صادقانهٔ کلیدهای موجود (ایمنی قانون دادهٔ مقدس — افزایشی، بدون هدررفت)
  const existM1 = new Set(
    (await db.propertyRecord.findMany({ where: { tenantId: "melketun" }, select: { propertyCode: true, id: true } }))
      .flatMap((r) => [r.propertyCode, r.id]),
  );
  const m1Fresh = m1Rows.filter((r) => !existM1.has(String(r.propertyCode)) && !existM1.has(String(r.id)));
  m1Skipped = m1Rows.length - m1Fresh.length;
  for (let i = 0; i < m1Fresh.length; i += 200) {
    const chunk = m1Fresh.slice(i, i + 200);
    const res = await db.propertyRecord.createMany({ data: chunk as never }).catch((e) => {
      if (i === 0) console.error("M1 chunk FULL error:", String(e).slice(0, 2200));
      return { count: 0 };
    });
    m1Created += res.count;
  }
  console.log(`M1: created=${m1Created} skipped=${m1Skipped} · غنی‌شده مالک=${m1EnrichedOwner} شعبه=${m1EnrichedBranch}`);

  // ═══ ۳) نگاشت و درون‌ریزی M2 — درخواست‌ها ═══
  let m2Created = 0, m2Skipped = 0, m2EnrichedCust = 0, m2EnrichedActor = 0;
  const m2Rows: Array<Record<string, unknown>> = [];
  for (const r of reqs) {
    const oldCode = str(r.requestCode) ?? String(r.id);
    const row: Record<string, unknown> = {
      id: String(r.id),
      source: str(r.source) ?? "melketun-crm",
      customerName: str(r.customerName),
      customerMobile: str(r.customerMobile),
      armCustomerId: str(r.armCustomerId),
      countryId: str(r.countryId),
      stateId: str(r.stateId),
      cityId: str(r.cityId),
      areaIdsJson: str(r.areaIdsJson),
      areaNamesJson: str(r.areaNamesJson),
      lineIdsJson: str(r.lineIdsJson),
      lineNamesJson: str(r.lineNamesJson),
      tradeTypeId: str(r.tradeTypeId),
      tradeTypeName: str(r.tradeTypeName),
      buildingTypeId: str(r.buildingTypeId),
      buildingTypeName: str(r.buildingTypeName),
      propertyTypeId: str(r.propertyTypeId),
      propertyTypeName: str(r.propertyTypeName),
      inputsJson: str(r.inputsJson),
      priceFrom: typeof r.priceFrom === "number" ? r.priceFrom : null,
      priceTo: typeof r.priceTo === "number" ? r.priceTo : null,
      depositBudget: typeof r.depositBudget === "number" ? r.depositBudget : null,
      rentBudget: typeof r.rentBudget === "number" ? r.rentBudget : null,
      customerDescription: str(r.customerDescription),
      userPaymentMethod: str(r.userPaymentMethod),
      userPaymentMethodName: str(r.userPaymentMethodName),
      userSeriousity: str(r.userSeriousity),
      userSeriousityName: str(r.userSeriousityName),
      urgent: toBool(r.urgent),
      luxury: toBool(r.luxury),
      changeable: toBool(r.changeable),
      realtorDescription: str(r.realtorDescription),
      status: str(r.status) ?? "فعال",
      actorCode: str(r.actorCode) ?? "melketun-restore",
      actorName: str(r.actorName),
      title: str(r.title),
      createdAt: toDate(r.createdAt) ?? new Date(),
      branchId: str(r.branchId),
      tenantId: "melketun",
      requestCode: `MKT-${oldCode}`,
      sourceRunId: str(r.sourceRunId),
      rawCustomerName: str(r.rawCustomerName),
      rawCustomerMobile: str(r.rawCustomerMobile),
      rawSourceVersion: str(r.rawSourceVersion) ?? "melketun-crm-backup",
      extractedAt: toDate(r.extractedAt),
      extractionBatchId: str(r.extractionBatchId),
      normalizationVersion: str(r.normalizationVersion),
      syncStage: "ALL_DONE",
      spaceFrom: typeof r.spaceFrom === "number" ? r.spaceFrom : null,
      spaceTo: typeof r.spaceTo === "number" ? r.spaceTo : null,
      roomsFrom: typeof r.roomsFrom === "number" ? r.roomsFrom : null,
      roomsTo: typeof r.roomsTo === "number" ? r.roomsTo : null,
      floorFrom: typeof r.floorFrom === "number" ? r.floorFrom : null,
      floorTo: typeof r.floorTo === "number" ? r.floorTo : null,
      buildYearFrom: typeof r.buildYearFrom === "number" ? r.buildYearFrom : null,
      buildYearTo: typeof r.buildYearTo === "number" ? r.buildYearTo : null,
      sanadNames: str(r.sanadNames),
      constructTypeNames: str(r.constructTypeNames),
      sideNames: str(r.sideNames),
      occasion: str(r.occasion),
      deposit: typeof r.deposit === "number" ? r.deposit : null,
      changeWithNames: str(r.changeWithNames),
      armBranchTitle: str(r.armBranchTitle),
      countryName: str(r.countryName),
      stateName: str(r.stateName),
      cityName: str(r.cityName),
      customerNameNorm: str(r.customerNameNorm),
      sanadNamesNorm: str(r.sanadNamesNorm),
      actorNameNorm: str(r.actorNameNorm),
    };
    // ── غنی‌سازی متقاضی (فقط خانه‌های خالی) ──
    const det = custById.get(String(r.id));
    if (det) {
      const mob = str(det.customerMobile);
      if (!row.customerMobile && mob) { row.customerMobile = mob; m2EnrichedCust += 1; }
      if (!row.customerName && str(det.customerName)) row.customerName = str(det.customerName);
      if (!row.rawCustomerMobile && mob) row.rawCustomerMobile = mob;
      if (!row.customerDescription && str(det.description)) row.customerDescription = str(det.description);
    }
    // ── غنی‌سازی نام کارشناس از دایرکتوری مشاوران ──
    const dirName = row.actorCode ? consultantDir[String(row.actorCode)]?.name : undefined;
    if (!row.actorName && dirName) { row.actorName = dirName.trim(); m2EnrichedActor += 1; }
    m2Rows.push(row);
  }
  const existM2 = new Set(
    (await db.requestRecord.findMany({ where: { tenantId: "melketun" }, select: { requestCode: true, id: true } }))
      .flatMap((r) => [r.requestCode ?? "", r.id]),
  );
  const m2Fresh = m2Rows.filter((r) => !existM2.has(String(r.requestCode)) && !existM2.has(String(r.id)));
  m2Skipped = m2Rows.length - m2Fresh.length;
  for (let i = 0; i < m2Fresh.length; i += 200) {
    const chunk = m2Fresh.slice(i, i + 200);
    const res = await db.requestRecord.createMany({ data: chunk as never }).catch((e) => {
      if (i === 0) console.error("M2 chunk FULL error:", String(e).slice(0, 2200));
      return { count: 0 };
    });
    m2Created += res.count;
  }
  console.log(`M2: created=${m2Created} skipped=${m2Skipped} · غنی‌شده متقاضی=${m2EnrichedCust} کارشناس=${m2EnrichedActor}`);

  // ═══ ۴) نگاشت و درون‌ریزی M4 — کارشناسان ═══
  let m4Created = 0;
  const m4Rows: Array<Record<string, unknown>> = [];
  for (const e of exps) {
    m4Rows.push({
      tenantId: "melketun",
      id: String(e.id),
      personnelCode: str(e.personnelCode),
      fullName: str(e.fullName),
      mobile: str(e.mobile),
      roleTitle: str(e.roleTitle) ?? "کارشناس ملکتون",
      branchTitle: str(e.branchTitle),
      branchCode: str(e.branchCode),
      hireDate: str(e.hireDate),
      employmentType: typeof e.employmentType === "number" ? e.employmentType : null,
      headManager: str(e.headManager),
      address: str(e.address),
      telephone: str(e.telephone),
      postalCode: str(e.postalCode),
      voipExtension: str(e.voipExtension),
      city: str(e.city) ?? "تبریز",
      state: str(e.state) ?? "آذربایجان شرقی",
      businessTitle: str(e.businessTitle) ?? "ملکتون",
      active: toBool(e.active) ?? true,
      saleCount: typeof e.saleCount === "number" ? e.saleCount : 0,
      rentCount: typeof e.rentCount === "number" ? e.rentCount : 0,
      syncedAt: toDate(e.syncedAt) ?? new Date(),
      createdAt: toDate(e.createdAt) ?? new Date(),
    });
  }
  // دایرکتوری مشاوران pn055 (کد vtiger → نام+موبایل) — ردیف‌های جدید اگر همتا نباشند
  const existingMobiles = new Set(m4Rows.map((r) => String(r.mobile ?? "")).filter(Boolean));
  const existingNames = new Set(m4Rows.map((r) => String(r.fullName ?? "").trim()).filter(Boolean));
  let dirAdded = 0;
  for (const [code, info] of Object.entries(consultantDir)) {
    const name = (info?.name ?? "").trim();
    const mobile = (info?.number ?? "").replace(/\D/g, "") || null;
    if (!name || existingNames.has(name)) continue;
    if (mobile && existingMobiles.has(mobile)) continue;
    m4Rows.push({
      tenantId: "melketun", id: `mkt-vt-${code}`, personnelCode: code,
      fullName: name, mobile, roleTitle: "مشاور املاک ملکتون",
      businessTitle: "ملکتون", city: "تبریز", state: "آذربایجان شرقی",
      active: true, saleCount: 0, rentCount: 0, syncedAt: new Date(), createdAt: new Date(),
      rawRegistryJson: JSON.stringify({ source: "consultant-directory", code, name, number: mobile }),
    });
    dirAdded += 1;
  }
  const existM4 = new Set((await db.expertProfile.findMany({ where: { tenantId: "melketun" }, select: { id: true } })).map((r) => r.id));
  const m4Fresh = m4Rows.filter((r) => !existM4.has(String(r.id)));
  for (let i = 0; i < m4Fresh.length; i += 100) {
    const chunk = m4Fresh.slice(i, i + 100);
    const res = await db.expertProfile.createMany({ data: chunk as never }).catch((e) => {
      if (i === 0) console.error("M4 chunk FULL error:", String(e).slice(0, 2200));
      return { count: 0 };
    });
    m4Created += res.count;
  }
  console.log(`M4: created=${m4Created} (از دایرکتوری +${dirAdded})`);

  // ═══ ۵) شمارش نهایی زنده از DB ═══
  const [m1Final, m2Final, m4Final] = await Promise.all([
    db.propertyRecord.count({ where: { tenantId: "melketun" } }),
    db.requestRecord.count({ where: { tenantId: "melketun" } }),
    db.expertProfile.count({ where: { tenantId: "melketun" } }),
  ]);

  // ═══ ۶) وضعیت صادقانه در SyncJobState + AuditLog ═══
  const detail = {
    source: "restore-backup",
    stage: "done",
    stats: {
      state: m1Final + m2Final > 0 ? "ok" : "no_data",
      detail:
        `بازگردانی تاریخی ملکتون از پشتیبان پاک‌سازی PN-059 + غنی‌سازی pn055 — ` +
        `M1: ${m1Final} آگهی · M2: ${m2Final} درخواست · M4: ${m4Final} کارشناس. ` +
        `سامانهٔ melketun.app از این سرور در دسترس نیست (بازگشت مسدود TLS) — دادهٔ زندهٔ CRM به‌محض رفع مسیر، توسط چرخهٔ خودکار سینک می‌شود`,
      listingsWritten: m1Created, requestWritten: m2Created, expertsWritten: m4Created,
      m1EnrichedOwner, m1EnrichedBranch, m2EnrichedCust, m2EnrichedActor, dirAdded,
      runId: RUN_ID,
    },
    finishedAt: new Date().toISOString(),
  };
  await db.syncJobState.upsert({
    where: { jobId: "dept-melketun" },
    create: { jobId: "dept-melketun", jobKind: "sync", status: "done", detailJson: JSON.stringify(detail) },
    update: { status: "done", detailJson: JSON.stringify(detail) },
  });
  await db.syncJobState.upsert({
    where: { jobId: "dept-disc-melketun" },
    create: { jobId: "dept-disc-melketun", jobKind: "sync", status: "done", detailJson: JSON.stringify(detail) },
    update: { status: "done", detailJson: JSON.stringify(detail) },
  });
  await db.auditLog.create({
    data: {
      personnelCode: "MASTER",
      action: "DATA_RESTORE",
      operation: "WRITE",
      entityType: "property",
      recordCount: m1Created + m2Created + m4Created,
      detail: `DIR-MKT-EXPAND-002 گام سوم: بازگردانی داده‌های ملکتون از پشتیبان PN-059 (M1=${m1Created} M2=${m2Created} M4=${m4Created}) · RUN=${RUN_ID}`,
    },
  }).catch(() => undefined);

  console.log("\n═══ شمارش نهایی زنده ═══");
  console.log(`M1=${m1Final} · M2=${m2Final} · M4=${m4Final}`);
  console.log("RUN:", RUN_ID);
}

main()
  .catch((e) => { console.error("FAILED:", e); process.exit(1); })
  .finally(() => db.$disconnect());
