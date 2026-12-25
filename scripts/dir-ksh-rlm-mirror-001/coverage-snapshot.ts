#!/usr/bin/env bun
/**
 * DIR-KSH-RLM-AZM-MIRROR-001 · پوشش قبل/بعد — سنجهٔ چهار فهرست (M1-M4)
 * خروجی: JSON + جدول خوانا از پوشش فیلدهای کلیدی برای KSH/RLM/AZM
 */
import { Database } from "bun:sqlite";
import { writeFileSync, mkdirSync } from "fs";
import { randomUUID } from "crypto";

const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
const q = (sql: string, ...p: any[]) => db.query(sql).all(...p) as any[];

const TENANTS: Array<[string, string]> = [["KSH", "kalanshahr"], ["RLM", "royalmelk"], ["AZM", "azarmelk"]];

function tenantWhere(col: string): string {
  // tenantId ممکن است با کلید کامل یا کوتاه ذخیره باشد
  return `(${col} IN (?, ?, ?, ?))`;
}
const TENANT_VALS = ["kalanshahr", "royalmelk", "azarmelk", "melk-tabriz"];

const coverage: Record<string, any> = {};
for (const [code, tkey] of TENANTS) {
  const tv = [tkey, code];
  const cl = (table: string, where: string, params: any[] = []) =>
    (q(`SELECT COUNT(*) c FROM ${table} WHERE tenantId IN (?, ?) ${where}`, ...tv, ...params)[0] as any).c;

  // M1 — آگهی
  const m1Total = cl("PropertyRecord", "");
  const m1OwnerName = cl("PropertyRecord", "AND (ownerName IS NOT NULL AND ownerName != '' AND rawOwnerName != 'نامشخص')");
  const m1OwnerMobile = cl("PropertyRecord", "AND (ownerMobile IS NOT NULL AND ownerMobile != '')");
  const m1AddressFull = cl("PropertyRecord", "AND (address IS NOT NULL AND address != '')");
  // آدرس عمیق = حاوی حداقل دو بخش (کوچه/پلاک/کوی) — طول ≥ 40 یا شامل «پلاک/کوچه/کوی/نبش»
  const m1AddressDeep = cl("PropertyRecord", "AND address IS NOT NULL AND (length(address) >= 40 OR address LIKE '%پلاک%' OR address LIKE '%کوچه%' OR address LIKE '%کوی%' OR address LIKE '%نبش%' OR address LIKE '%بلوار%')");

  // M2 — درخواست (قیمت = بازهٔ priceFrom/priceTo یا بودجه‌ها)
  const m2Total = cl("RequestRecord", "");
  const m2Name = cl("RequestRecord", "AND (customerName IS NOT NULL AND customerName != '')");
  const m2Mobile = cl("RequestRecord", "AND (customerMobile IS NOT NULL AND customerMobile != '')");
  const m2Price = cl("RequestRecord", "AND ((priceFrom IS NOT NULL AND priceFrom > 0) OR (priceTo IS NOT NULL AND priceTo > 0) OR (depositBudget IS NOT NULL AND depositBudget > 0) OR (rentBudget IS NOT NULL AND rentBudget > 0))");

  // M3 — معامله
  const m3Total = cl("TransactionRecord", "");
  const m3Parties = cl("TransactionRecord", "AND ((propertyCustomer IS NOT NULL AND propertyCustomer != '') OR (requestCustomer IS NOT NULL AND requestCustomer != ''))");

  // M4 — کارشناس
  const m4Total = cl("ExpertRecord", "");
  const m4Mobile = cl("ExpertRecord", "AND (mobile IS NOT NULL AND mobile != '')");
  const m4TotalProfile = cl("ExpertProfile", "");
  const m4MobileProfile = cl("ExpertProfile", "AND (mobile IS NOT NULL AND mobile != '')");

  coverage[code] = {
    M1: { total: m1Total, ownerName: m1OwnerName, ownerMobile: m1OwnerMobile, address: m1AddressFull, addressDeep: m1AddressDeep },
    M2: { total: m2Total, customerName: m2Name, customerMobile: m2Mobile, price: m2Price },
    M3: { total: m3Total, parties: m3Parties },
    M4: { total: m4Total, mobile: m4Mobile, totalProfile: m4TotalProfile, mobileProfile: m4MobileProfile },
  };
}
db.close();

// ─── خروجی ───
const outDir = "/home/z/my-project/download/DIR-KSH-RLM-AZM-MIRROR-001";
mkdirSync(outDir, { recursive: true });
const label = process.argv[2] ?? "coverage";
writeFileSync(`${outDir}/${label}.json`, JSON.stringify({ at: new Date().toISOString(), label, coverage }, null, 2));
console.log(`پوشش ${label} — ${new Date().toISOString()}`);
for (const [code] of TENANTS) {
  const c = coverage[code];
  const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}٪` : "—");
  console.log(`\n${code}:`);
  console.log(`  M1 آگهی: total=${c.M1.total} · مالک‌نام=${c.M1.ownerName} (${pct(c.M1.ownerName, c.M1.total)}) · مالک‌موبایل=${c.M1.ownerMobile} (${pct(c.M1.ownerMobile, c.M1.total)}) · آدرس=${c.M1.address} (${pct(c.M1.address, c.M1.total)}) · آدرس‌عمیق=${c.M1.addressDeep}`);
  console.log(`  M2 درخواست: total=${c.M2.total} · نام=${c.M2.customerName} · موبایل=${c.M2.customerMobile} · قیمت=${c.M2.price}`);
  console.log(`  M3 معامله: total=${c.M3.total} · طرفین=${c.M3.parties}`);
  console.log(`  M4 کارشناس: total=${c.M4.total} · موبایل=${c.M4.mobile} (${pct(c.M4.mobile, c.M4.total)}) · پروفایل=${c.M4.totalProfile} (موبایل=${c.M4.mobileProfile})`);
}
