#!/usr/bin/env bun
/**
 * DIR-RLM-ESTATE-POOL-2026-12-26 · گام سوم مالک — استخراج اطلاعات مالک M1 رویال‌ملک
 * از «همان مسیر» استخراج متقاضی M2 (پلتفرم جهات v2 + توکن نقش USER از خزانه):
 * ---------------------------------------------------------------------------
 * مسیر M2 (تحلیل فراژرف — همین زنجیره):
 *   clientEstateRequest/pending (authed) → ردیف‌های تودرتو {estateRequest:{…,user:
 *   {firstName,lastName,phoneNumber}}, otherActiveAdvisors} → mapDiscoveredRequestRow
 *   (nestedV2) → متقاضی/قیمت/عنوان/مناطق → RequestRecord (RLM-{code})
 * مسیر M1 (عین همان پلتفرم — تازه):
 *   estate/getList (authed USER) → ۲۱۳ املاک با ownerships[{userId,percentage}] ·
 *   adviserIds · creatorId · estateUuid → وصلهٔ افزایشی detailsJson روی RLM-{estateCode}
 *   (عین الگوی KSH-estate-pool: برچسب‌های «(authed)» — صفر تکرار، قانون دادهٔ مقدس)
 * افق صادقانه: تماس متن مالک (نام/موبایل) در هیچ اندپوینت نقش USER نیست
 * (user/owner/getList → 403 role_limited) — مالکیت با userId+percent ثبت می‌شود.
 */
import { db } from "@/lib/db";
import { PrismaClient } from "@prisma/client";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";

const pdb = new PrismaClient();
const dept = getJahatDepartment("royalmelk")!;
const out: Record<string, unknown> = {
  directive: "DIR-RLM-ESTATE-POOL-2026-12-26",
  step: "گام سوم مالک — همان مسیر M2 برای M1",
  at: new Date().toISOString(),
  endpoint: "/api/v1/estate/getList (Bearer USER)",
};

await refreshVaultSessionTokens(db, "royalmelk").catch(() => null);
const sess = await readMotherSession(db, "royalmelk");
const token = sess?.token ?? sess?.localStorage?.["token"] ?? null;
if (!token) { console.log("no RLM session"); process.exit(2); }
const H = { Accept: "application/json", Authorization: `Bearer ${token}` };

async function getJson(path: string): Promise<{ status: number; j: Record<string, unknown> | null }> {
  try {
    const res = await fetch(`${dept.apiBase}${path}`, { headers: H, cache: "no-store", signal: AbortSignal.timeout(25000) });
    if (!res.ok) return { status: res.status, j: null };
    return { status: 200, j: (await res.json()) as Record<string, unknown> };
  } catch { return { status: 0, j: null }; }
}

// ۱) واکشی کامل استخر
const first = await getJson("/api/v1/estate/getList?page=1&limit=100");
if (first.status !== 200) { console.log("first page failed:", first.status); process.exit(2); }
const meta = (first.j?.meta ?? {}) as { total?: number; totalPages?: number };
const rows = ((first.j?.data ?? []) as Array<Record<string, unknown>>).slice();
for (let p = 2; p <= (meta.totalPages ?? 1); p++) {
  const r = await getJson(`/api/v1/estate/getList?page=${p}&limit=100`);
  if (r.status !== 200) break;
  rows.push(...((r.j?.data ?? []) as Array<Record<string, unknown>>));
}
console.log(`استخر RLM: ${rows.length} املاک (meta.total=${meta.total})`);

// ۲) ادغام افزایشی در detailsJson ردیف‌های RLM-{estateCode} (عین الگوی KSH)
let patched = 0, noTarget = 0, withOwnerships = 0;
const advisersSeen = new Map<string, string>(); // adviserName → phoneNumber (برای M4)
for (const r of rows) {
  const estateCode = String(r.estateCode ?? "").trim();
  if (!estateCode) continue;
  const ownerships = Array.isArray(r.ownerships) ? r.ownerships : [];
  if (ownerships.length > 0) withOwnerships++;
  const target = await pdb.propertyRecord.findFirst({
    where: { tenantId: "royalmelk", propertyCode: `RML-${estateCode}` },
    select: { id: true, detailsJson: true, title: true, status: true, meterage: true, address: true, createdAt: true },
  } as never) as { id: string; detailsJson: string | null; title: string | null; status: string | null; meterage: unknown; address: string | null; createdAt: Date } | null;
  if (!target) { noTarget++; continue; }

  let arr: Array<{ label: string; value: string }> = [];
  try { const parsed = JSON.parse(target.detailsJson ?? "[]"); if (Array.isArray(parsed)) arr = parsed; } catch { arr = []; }
  const existing = new Set(arr.map((x) => x.label));
  const add = (label: string, v: unknown) => {
    if (v === undefined || v === null || v === "" || existing.has(label)) return;
    arr.push({ label, value: typeof v === "string" ? v : JSON.stringify(v) });
  };
  add("estateUuid (authed)", r.id);
  add("estateCode (authed)", r.estateCode);
  add("ownerships (authed)", ownerships);
  add("adviserIds (authed)", r.adviserIds);
  add("creatorId (authed)", r.creatorId);
  add("وضعیت (authed)", r.archiveStatus ?? r.status);
  add("تاریخ ثبت مبدأ (authed)", r.createdAt ? new Date(String(r.createdAt)).toISOString().slice(0, 10) : null);

  const patch: Record<string, unknown> = { detailsJson: JSON.stringify(arr), updatedAt: new Date() };
  if (!target.title && typeof r.title === "string") patch.title = r.title;
  if (!target.address && typeof r.approximateAddress === "string" && r.approximateAddress.trim()) patch.address = r.approximateAddress.trim();
  if (target.status == null && typeof r.status === "string") patch.status = r.status;
  if (target.meterage == null && typeof r.metrage === "number") patch.meterage = r.metrage;
  if (target.createdAt == null && typeof r.createdAt === "string") patch.createdAt = new Date(r.createdAt);
  await pdb.propertyRecord.update({ where: { id: target.id }, data: patch as never });
  patched++;
}

// ۳) کارشناسان مشاور از جزئیات عمومی (همان پلتفرم — public/estate/{uuid}):
//    advisers[{firstName,lastName,phoneNumber}] → تکمیل موبایل رجیستری M4 رویال‌ملک
let m4Filled = 0;
const advisorSample = rows.slice(0, 40); // نمونهٔ کنترل‌شده برای جلوگیری از بار شبکه
for (const r of advisorSample) {
  const uuid = String(r.id ?? "");
  if (!uuid) continue;
  const det = await getJson(`/api/v1/public/estate/${encodeURIComponent(uuid)}`);
  if (det.status !== 200) continue;
  const d = (det.j?.data ?? {}) as { advisers?: Array<{ firstName?: string; lastName?: string; phoneNumber?: string }> };
  for (const a of d.advisers ?? []) {
    const name = [a.firstName ?? "", a.lastName ?? ""].join(" ").trim();
    if (name) advisersSeen.set(name, a.phoneNumber ?? "");
  }
}
for (const [name, phone] of advisersSeen) {
  if (!phone) continue;
  const existingProfile = await pdb.expertProfile.findFirst({
    where: { tenantId: "royalmelk", fullName: name },
    select: { id: true, mobile: true },
  } as never) as { id: string; mobile: string | null } | null;
  if (existingProfile && !existingProfile.mobile) {
    await pdb.expertProfile.update({ where: { id: existingProfile.id }, data: { mobile: phone, updatedAt: new Date() } });
    m4Filled++;
  }
}

out.pool = { metaTotal: meta.total, fetched: rows.length, withOwnerships, patched, noTarget };
out.m4Advisers = { distinctAdvisers: advisersSeen.size, mobilesFilled: m4Filled };
out.honestNote =
  "تماس متن مالک (نام/موبایل) پشت اندپوینت‌های نقش مشاور است (user/owner/getList → 403) — مالکیت با userId+percentage در detailsJson ثبت شد؛ عین وضعیت کلانشهر";

console.log(JSON.stringify(out, null, 1));
// شاهد AuditLog
await pdb.auditLog.create({
  data: {
    action: "RLM_ESTATE_POOL",
    detail: `گام سوم مالک — همان مسیر M2 برای M1: ${patched} املاک با مالکیت‌های authed وصله شد`,
    createdAt: new Date(),
  },
} as never).catch(() => undefined);
await pdb.$disconnect();
await db.$disconnect();
