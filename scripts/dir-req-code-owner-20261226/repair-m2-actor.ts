#!/usr/bin/env bun
/**
 * DIR-REQ-CODE-OWNER-2026-12-26 · گام اول — ترمیم دادهٔ ستون «کارشناس» M2
 * ---------------------------------------------------------------------------
 * ۱) RLM: واکشی استخر ادعاپذیر clientEstateRequest/pending (creator درون خود
 *    ردیف) → تکمیل نام+کد کارشناس ثبت‌کنندهٔ ۸۵ ردیف M2 رویال‌ملک (فقط تهی‌ها —
 *    قانون دادهٔ مقدس: صفر بازنویسی مقدار موجود).
 * ۲) AZM: پاک‌سازی صادقانهٔ کارشناس‌های جعلی (عنوان‌های متقاضی: «آقای»/«دکتر»/
 *    نام‌کوچک مشتری — شاهد ۱۳۴ ردیف) → NULL؛ نام‌های واقعی رجیستری M4 پابرجا.
 * ۳) KSH: وارسی جزئیات ۲ درخواست از clientEstateRequest/get (creator/advisor).
 * ۴) M4: تکمیل موبایل پروفایل‌های هم‌نام کارشناسان ثبت‌کننده (الگوی rlm-estate-pool).
 * شاهد: download/DIR-REQ-CODE-OWNER-20261226/m2-actor-repair.json
 */
import { db } from "@/lib/db";
import { PrismaClient } from "@prisma/client";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";
import { requestNormColumns } from "@/lib/search-norm";
import { mkdirSync, writeFileSync } from "node:fs";

const pdb = new PrismaClient();
const OUT_DIR = "/home/z/my-project/download/DIR-REQ-CODE-OWNER-20261226";
mkdirSync(OUT_DIR, { recursive: true });
const evidence: Record<string, unknown> = {
  directive: "DIR-REQ-CODE-OWNER-2026-12-26",
  step: "گام اول — ترمیم دادهٔ ستون کارشناس M2 (RLM تکمیل · AZM پاک‌سازی · KSH وارسی)",
  at: new Date().toISOString(),
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const APPELLATION_ONLY_RE =
  /^(آقای|اقای|آقا|خانم|دکتر|دکتز|مهندس|وکیل|تست|آذرمک|آذرملک|مسیحا|ملکا|پسر\s*اقای|خانم\s*تبریزی)\s*$/;

async function authedGet(key: string, path: string) {
  const dept = getJahatDepartment(key)!;
  const sess = await readMotherSession(db, key);
  const token = sess?.token ?? null;
  const res = await fetch(`${dept.apiBase}${path}`, {
    headers: { Accept: "application/json", Authorization: `Bearer ${token ?? ""}` },
    cache: "no-store",
    signal: AbortSignal.timeout(25000),
  });
  return { status: res.status, json: (await res.json().catch(() => null)) as any };
}

/* ═══════════ ۱) RLM — تکمیل کارشناس از استخر pending (creator درون ردیف) ═══════════ */
const rlmStats = { poolRows: 0, withCreator: 0, filled: 0, alreadyHad: 0, notFound: 0, m4MobileFilled: 0, creatorsSeen: {} as Record<string, string> };
{
  await refreshVaultSessionTokens(db, "royalmelk").catch(() => null);
  const rows: Array<Record<string, unknown>> = [];
  for (let page = 1; page <= 12; page++) {
    const r = await authedGet("royalmelk", `/api/v1/clientEstateRequest/pending?page=${page}&limit=50`);
    if (r.status !== 200) break;
    const batch = r.json?.data ?? [];
    if (!Array.isArray(batch) || batch.length === 0) break;
    rows.push(...batch);
    if (rows.length >= (r.json?.meta?.total ?? 0)) break;
    await sleep(600);
  }
  rlmStats.poolRows = rows.length;

  for (const row of rows) {
    const erq = (row.estateRequest ?? row) as Record<string, unknown>;
    const uuid = String(erq.id ?? "");
    if (!uuid) continue;
    const customerUser = (erq.user ?? {}) as Record<string, unknown>;
    const advisorObj = ((erq.advisor ?? null) as Record<string, unknown> | null);
    const creatorObj = ((erq.creator ?? null) as Record<string, unknown> | null);
    const pickExpert = (): { name: string; phone: string | null; userCode: string | null } | null => {
      for (const obj of [advisorObj, creatorObj]) {
        if (!obj || typeof obj !== "object") continue;
        if (customerUser.id && obj.id === customerUser.id) continue; // خودثبتی — متقاضی است
        const full = [obj.firstName ?? "", obj.lastName ?? ""].map((v) => (typeof v === "string" ? v.trim() : "")).join(" ").trim();
        if (!full || APPELLATION_ONLY_RE.test(full)) continue;
        return {
          name: full,
          phone: typeof obj.phoneNumber === "string" && obj.phoneNumber.trim() ? obj.phoneNumber.trim() : null,
          userCode: obj.userCode !== undefined && obj.userCode !== null ? String(obj.userCode) : null,
        };
      }
      return null;
    };
    const expert = pickExpert();
    const existing = await pdb.requestRecord.findFirst({
      where: { requestCode: `RML-${uuid}` },
      select: { id: true, actorName: true },
    } as never) as { id: string; actorName: string | null } | null;
    if (!existing) { rlmStats.notFound++; continue; }
    if (expert) {
      rlmStats.withCreator++;
      rlmStats.creatorsSeen[expert.name] = expert.phone ?? rlmStats.creatorsSeen[expert.name] ?? "";
    }
    if (!expert) continue;
    if (existing.actorName && existing.actorName.trim() !== "") { rlmStats.alreadyHad++; continue; }
    const norm = requestNormColumns({ actorName: expert.name } as never) as { actorNameNorm: string | null };
    await pdb.requestRecord.update({
      where: { id: existing.id },
      data: {
        actorName: expert.name,
        actorNameNorm: norm.actorNameNorm,
        actorCode: expert.userCode ? `RML-${expert.userCode}` : undefined,
        updatedAt: new Date(),
      } as never,
    });
    rlmStats.filled++;
    await sleep(80);
  }

  // M4: موبایل کارشناسان ثبت‌کننده (الگوی rlm-estate-pool — فقط پروفایل هم‌نام بی‌موبایل)
  for (const [name, phone] of Object.entries(rlmStats.creatorsSeen)) {
    if (!phone) continue;
    const profile = await pdb.expertProfile.findFirst({
      where: { tenantId: "royalmelk", fullName: name },
      select: { id: true, mobile: true },
    } as never) as { id: string; mobile: string | null } | null;
    if (profile && !profile.mobile) {
      await pdb.expertProfile.update({ where: { id: profile.id }, data: { mobile: phone, updatedAt: new Date() } } as never);
      rlmStats.m4MobileFilled++;
    }
  }
}
evidence.rlm = rlmStats;

/* ═══════════ ۲) AZM — پاک‌سازی صادقانهٔ کارشناس‌های جعلی ═══════════ */
const azmStats = { rows: 0, withName: 0, keptReal: 0, cleaned: 0 };
{
  const profiles = await pdb.expertProfile.findMany({
    where: { tenantId: "azarmelk" },
    select: { fullName: true },
  } as never) as Array<{ fullName: string | null }>;
  const normName = (n: string) => n.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\u200C/g, " ").replace(/\s+/g, " ").trim();
  const exact = new Set(profiles.map((p) => p.fullName ?? "").filter(Boolean));
  const normSet = new Set(profiles.map((p) => normName(p.fullName ?? "")).filter(Boolean));

  const azmRows = await pdb.requestRecord.findMany({
    where: { tenantId: "azarmelk", actorName: { not: null } },
    select: { id: true, actorName: true, customerName: true },
  } as never) as Array<{ id: string; actorName: string | null; customerName: string | null }>;
  azmStats.rows = azmRows.length;
  for (const r of azmRows) {
    const name = (r.actorName ?? "").trim();
    if (name === "") continue;
    azmStats.withName++;
    if (exact.has(name) || normSet.has(normName(name))) { azmStats.keptReal++; continue; }
    // نام جعلی (عنوان متقاضی/نام‌کوچک/هم‌نام متقاضی) → NULL صادقانه
    // (منبع v1 آذرملک فیلد کارشناس ثبت‌کننده ندارد — قانون ۱۶: تهی صادقانه)
    await pdb.requestRecord.update({
      where: { id: r.id },
      data: { actorName: null, actorNameNorm: null, updatedAt: new Date() },
    } as never).catch(() => undefined);
    azmStats.cleaned++;
    await sleep(40);
  }
}
evidence.azm = azmStats;

/* ═══════════ ۳) KSH — وارسی جزئیات ۲ درخواست (creator/advisor) ═══════════ */
const kshStats = { checked: 0, matches: [], filled: 0 };
{
  const kshRows = await pdb.requestRecord.findMany({
    where: { tenantId: "kalanshahr" },
    select: { id: true, requestCode: true, actorName: true },
  } as never) as Array<{ id: string; requestCode: string; actorName: string | null }>;
  await refreshVaultSessionTokens(db, "kalanshahr").catch(() => null);
  for (const row of kshRows) {
    const uuid = row.requestCode.replace(/^KSH-/, "");
    const det = await authedGet("kalanshahr", `/api/v1/clientEstateRequest/get?requestId=${uuid}`);
    kshStats.checked++;
    const erq = det.json?.data?.requestResult?.estateRequest ?? null;
    if (!erq) { kshStats.matches.push({ code: row.requestCode, detailStatus: det.status, verdict: "جزئیات نایافت" }); continue; }
    const expertObj = [erq.advisor, erq.creator].find((o: unknown) => o && typeof o === "object") as Record<string, unknown> | undefined;
    const srcName = expertObj ? [expertObj.firstName ?? "", expertObj.lastName ?? ""].map((v) => (typeof v === "string" ? v.trim() : "")).join(" ").trim() : "";
    const verdict = srcName && row.actorName === srcName ? "تطبیق کامل" : srcName ? `مبدأ: ${srcName} · DB: ${row.actorName ?? "تهی"}` : "مبدأ فیلد مشاور ندارد";
    kshStats.matches.push({ code: row.requestCode, sourceExpert: srcName || null, dbExpert: row.actorName, verdict });
    if (!row.actorName && srcName) {
      const norm = requestNormColumns({ actorName: srcName } as never) as { actorNameNorm: string | null };
      await pdb.requestRecord.update({
        where: { id: row.id },
        data: { actorName: srcName, actorNameNorm: norm.actorNameNorm, updatedAt: new Date() },
      } as never);
      kshStats.filled++;
    }
    await sleep(700);
  }
}
evidence.ksh = kshStats;

writeFileSync(`${OUT_DIR}/m2-actor-repair.json`, JSON.stringify(evidence, null, 1));
console.log(JSON.stringify(evidence, null, 1));
await pdb.auditLog.create({
  data: {
    action: "DIR_REQ_CODE_OWNER_M2_ACTOR_REPAIR",
    detail: `گام اول مالک — RLM: ${rlmStats.filled} تکمیل از creator · AZM: ${azmStats.cleaned} پاک‌سازی جعلی · KSH: ${kshStats.checked} وارسی`,
    createdAt: new Date(),
  },
} as never).catch(() => undefined);
await pdb.$disconnect();
await db.$disconnect();
