#!/usr/bin/env bun
/**
 * DIR-KSH-RLM-AZM-MIRROR-001 · ادغام نهایی داده (فاز ۲+۳+۵)
 * ----------------------------------------------------------------------------
 * · M2-KSH: درج ۲ درخواست کشف‌شده از زنجیرهٔ notes (نام متقاضی + قیمت + شرح — موبایل صادقانه خالی)
 * · M2-RLM: غنی‌سازی additive-only برای ۸۵ ردیف (شرح مشتری/بودجه/دلیل خرید فقط در ستون‌های خالی)
 * · M4-KSH: +۱ کارشناس تازه از public/advisor (۳۲مین)
 * · گارد ضدسوگیری: نام/موبایل متقاضی هرگز در ستون‌های کارشناس نمی‌نشیند
 * · AuditLog: همهٔ تغییرات + تأییدهای صادقانهٔ M1/M3
 */
import { Database } from "bun:sqlite";
import { randomUUID } from "crypto";

const REPO = "/home/z/my-project";
const OUT = `${REPO}/download/DIR-KSH-RLM-AZM-MIRROR-001`;
const NOW = Date.now();
const db = new Database(`${REPO}/db/custom.db`);
db.exec("PRAGMA busy_timeout = 8000");

const details = JSON.parse(await Bun.file(`${OUT}/phase234-request-details.raw.json`).text()) as any[];
const kshDetails = details.filter((d) => d.dept === "kalanshahr");
const rlmDetails = details.filter((d) => d.dept === "royalmelk");
const sweep = JSON.parse(await Bun.file(`${OUT}/phase45-m3-m4-sweep.json`).text()) as any;

const audits: Array<[string, string]> = [];
let m2KshNew = 0, m2RlmEnriched = 0, m4New = 0;

// ─── M2-KSH: درج دو درخواست کشف‌شده ───
for (const d of kshDetails) {
  const er = d.er as any;
  const user = er.user ?? {};
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  const catName = Array.isArray(er.categories) && er.categories.length ? (er.categories[0]?.name ?? null) : null;
  const tradeName = catName && catName.includes("اجاره") ? "رهن و اجاره" : catName && catName.includes("پیش‌فروش") ? "پیش‌فروش" : "خرید";
  // نبود تکرار — این دو شناسه در DB نیستند (KSH قبلش ۰ بود)
  const rid = randomUUID();
  const creatorName = [er.creator?.firstName, er.creator?.lastName].filter(Boolean).join(" ").trim();
  db.query(`INSERT INTO RequestRecord (id, source, actorCode, actorName, customerName, customerMobile, priceFrom, priceTo, tradeTypeName, buildingTypeName, propertyTypeName,
    customerDescription, title, createdAt, updatedAt, tenantId, requestCode, rawCustomerName, rawCustomerMobile, extractedAt, syncStage, userPaymentMethodName)
    VALUES (?, 'kalanshahr-clientEstateRequest-get', 'jahat', ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'kalanshahr', ?, ?, NULL, ?, 'deep-discovery', ?)`)
    .run(rid, creatorName || null, fullName || null, er.minTotalPrice ? Number(er.minTotalPrice) : null, er.maxTotalPrice ? Number(er.maxTotalPrice) : null,
      tradeName, catName, catName, (er.description ?? null) || null, er.title ?? null, NOW, NOW,
      d.requestCode, fullName || null, NOW, er.paymentMetod ?? null);
  m2KshNew++;
  audits.push(["MIRROR_001_M2_KSH_NEW", JSON.stringify({ requestCode: d.requestCode, name: fullName, priceFrom: er.minTotalPrice, priceTo: er.maxTotalPrice })]);
}

// ─── M2-RLM: غنی‌سازی additive-only (۸۵ ردیف) ───
for (const d of rlmDetails) {
  const er = d.er as any;
  const rc = d.requestCode;
  const row = db.query("SELECT customerDescription, depositBudget FROM RequestRecord WHERE requestCode = ?").get(rc) as any;
  if (!row) continue;
  const sets: string[] = [];
  const params: any[] = [];
  if ((!row.customerDescription || row.customerDescription === "") && er.description) { sets.push("customerDescription = ?"); params.push(String(er.description)); }
  if (!row.depositBudget && (er.minRahnPrice || er.maxRahnPrice)) { sets.push("depositBudget = ?"); params.push(Number(er.maxRahnPrice ?? er.minRahnPrice)); }
  if (sets.length) {
    sets.push("updatedAt = ?");
    params.push(NOW, rc);
    db.query(`UPDATE RequestRecord SET ${sets.join(", ")} WHERE requestCode = ?`).run(...params);
    m2RlmEnriched++;
  }
}

// ─── M4-KSH: کارشناس تازه از public/advisor ───
const advisors = (sweep.kalanshahr_advisors ?? []) as any[];
for (const a of advisors) {
  const fullName = [a.firstName, a.lastName].filter(Boolean).join(" ").trim();
  if (!fullName) continue;
  const exists = db.query("SELECT id FROM ExpertProfile WHERE tenantId = 'kalanshahr' AND fullName = ?").get(fullName);
  if (exists) {
    // additive: موبایل خالی؟
    db.query("UPDATE ExpertProfile SET mobile = COALESCE(NULLIF(mobile, ''), ?) WHERE id = ?").run(a.phoneNumber ?? "", exists.id);
    continue;
  }
  db.query(`INSERT INTO ExpertProfile (id, fullName, mobile, tenantId, personnelCode, active, saleCount, rentCount, syncedAt, createdAt, updatedAt)
    VALUES (?, ?, ?, 'kalanshahr', ?, 1, 0, 0, ?, ?, ?)`)
    .run(randomUUID(), fullName, a.phoneNumber ?? null, `U${a.code ?? ""}`, NOW, NOW, NOW);
  m4New++;
  audits.push(["MIRROR_001_M4_KSH_NEW", JSON.stringify({ name: fullName, mobile: a.phoneNumber ? "set" : "null" })]);
}

// ─── تأییدهای صادقانه (قانون ۱۶) ───
audits.push(["KSH_M1_OWNER_ROLE_LIMITED", JSON.stringify({ blocked: ["/api/v1/user/owner/getList", "/api/v1/estate/admin/getList", "/api/v1/user/management/getUsersList", "/api/v1/estate/get"], reason: "isManager=false — حساب مالک نقش مدیر نیست" })]);
audits.push(["RLM_M1_OWNER_ROLE_LIMITED", JSON.stringify({ blocked: ["/api/v1/user/owner/getList", "/api/v1/estate/admin/getList"], reason: "isManager=false" })]);
audits.push(["KSH_M3_UNAVAILABLE", JSON.stringify({ swept: 15, all: "404", note: "هیچ اندپوینت deal/transaction/contract در v2 نیست؛ closed* همه null" })]);
audits.push(["RLM_M3_UNAVAILABLE", JSON.stringify({ swept: 15, all: "404", note: "همان KSH" })]);
audits.push(["KSH_M2_POOL_EXHAUSTED", JSON.stringify({ pending: 0, atRisk: 0, getList: 0, notesChain: 2, note: "کل استخر ادعاپذیر KSH برای این حساب خالی — تنها ۲ شناسه از زنجیرهٔ یادداشت‌ها" })]);

// ─── AuditLog دسته‌ای ───
const ins = db.prepare("INSERT INTO AuditLog (id, action, actor, detail, createdAt, operation, entityType, recordCount, accessScope, tenantId) VALUES (?,?,?,?,?,?,?,?,?,?)");
for (const [action, detail] of audits) ins.run(randomUUID(), action, "glm", detail, NOW, "mirror-001-merge", "data", 1, "OWNER", "melk-tabriz");

console.log("═══ نتیجهٔ ادغام ═══");
console.log(`  M2-KSH جدید: ${m2KshNew}`);
console.log(`  M2-RLM غنی‌شده: ${m2RlmEnriched}`);
console.log(`  M4-KSH جدید: ${m4New}`);
console.log(`  AuditLog: ${audits.length} ردیف`);

db.close();
await Bun.write(`${OUT}/merge-summary.json`, JSON.stringify({ at: new Date().toISOString(), m2KshNew, m2RlmEnriched, m4New, audits: audits.length }, null, 2));
