#!/usr/bin/env bun
/**
 * DIR-COUNCIL-VERIFY-2026-12-25 · گام ۱-ب — بازگردانی وصلهٔ استخر authed کلانشهر
 * ---------------------------------------------------------------------------
 * رگرسیون یافت‌شده در راستی‌آمایی گام اول: ادغام ownerships (۶۹۳ ردیف · شاهد
 * AuditLog KSH_ESTATE_POOL merge=693 در ۱۴۰۵/۱۰/۱۴ ۰۰:۲۸) بعدها با سینک کاتالوگ
 * ۱۶:xx همان روز بازنویسی شد و detailsJson ردیف‌های اصلی افزودنی‌های authed را
 * از دست داد (۷۰۵ ردیف بازنویسی‌شده). این اسکریپت:
 *   ۱) توکن خزانهٔ کلانشهر را تازه می‌کند (refreshVaultSessionTokens)
 *   ۲) استخر کامل estate/getList (authed) را با تأخیر قانون ۱۳ می‌خواند
 *   ۳) وصلهٔ افزایشی را عین الگوی merge قبلی روی ردیف‌های اصلی KSH-{estateCode}
 *      می‌نشاند (صفر حذف · صفر تکرار — قانون دادهٔ مقدس)
 *   ۴) شاهد AuditLog + گزارش JSON در download/DIR-COUNCIL-VERIFY-2026-12-25/
 * اجرا: bun --smol run scripts/dir-council-verify-2026-12-25/ksh-ownerships-restore.ts
 */
import { PrismaClient } from "@prisma/client";
import { refreshVaultSessionTokens } from "../../src/lib/integrations/jahat/owner-discovery";

const db = new PrismaClient();
const BASE = "https://api.kalanshahr.com";
const OUT = "download/DIR-COUNCIL-VERIFY-2026-12-25/ksh-ownerships-restore.json";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PAGE_DELAY = 1500; // قانون ۱۳
const LIMIT = 50;

async function fetchPage(token: string, page: number) {
  const res = await fetch(`${BASE}/api/v1/estate/getList?page=${page}&limit=${LIMIT}`, {
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
  });
  const text = await res.text();
  let j: Record<string, unknown> | null = null;
  try { j = JSON.parse(text) as Record<string, unknown>; } catch { /* */ }
  return { status: res.status, j };
}

async function main() {
  console.log("═══ گام ۱-ب — بازگردانی ownerships استخر authed کلانشهر ═══");
  const rotated = await refreshVaultSessionTokens(db, "kalanshahr").catch(() => null);
  const token = rotated?.accessToken;
  if (!token) { console.error("توکن تازه نشد"); process.exit(2); }

  const first = await fetchPage(token, 1);
  if (first.status !== 200 || !first.j) { console.error("صفحهٔ نخست:", first.status); process.exit(2); }
  const arr1 = (first.j.data ?? first.j.list ?? []) as Array<Record<string, unknown>>;
  const meta = (first.j.meta ?? {}) as Record<string, unknown>;
  const totalCount = Number(meta.totalCount ?? meta.total ?? arr1.length ?? 0);
  console.log(`کل استخر: ${totalCount} · صفحهٔ ۱: ${arr1.length}`);

  const all: Array<Record<string, unknown>> = [...arr1];
  const maxPage = Math.min(Math.ceil((totalCount || 10) / LIMIT) + 2, 60);
  for (let page = 2; page <= maxPage; page++) {
    const r = await fetchPage(token, page);
    if (r.status !== 200 || !r.j) break;
    const rows = ((r.j.data ?? r.j.list ?? []) as Array<Record<string, unknown>>);
    if (rows.length === 0) break;
    all.push(...rows);
    if (page % 5 === 0) console.log(`  صفحهٔ ${page}: تجمعی ${all.length}`);
    await sleep(PAGE_DELAY);
  }
  const withOwnerships = all.filter((r) => Array.isArray(r.ownerships) && (r.ownerships as unknown[]).length > 0);
  console.log(`ردیف‌های واکشی: ${all.length} · دارای ownerships: ${withOwnerships.length}`);

  /* وصلهٔ افزایشی عین الگوی merge قبلی — برچسب‌های (authed) */
  let matched = 0, patched = 0, alreadyPatched = 0, noMatch = 0;
  for (const row of all) {
    const estateCode = row.estateCode;
    if (!estateCode) continue;
    const target = await db.propertyRecord.findFirst({
      where: { tenantId: "kalanshahr", propertyCode: `KSH-${estateCode}` },
      select: { id: true, title: true, detailsJson: true },
    } as never) as { id: string; title: string | null; detailsJson: string | null } | null;
    if (!target) { noMatch++; continue; }
    matched++;

    let arr: Array<{ label: string; value: string }> = [];
    try {
      const parsed = JSON.parse(target.detailsJson ?? "[]");
      if (Array.isArray(parsed)) arr = parsed as typeof arr;
    } catch { arr = []; }
    const existingLabels = new Set(arr.map((x) => x.label));
    const add = (label: string, v: unknown) => {
      if (v === undefined || v === null || v === "") return;
      if (existingLabels.has(label)) return; // افزایشی — روی پر نمی‌نشیند
      arr.push({ label, value: typeof v === "string" ? v : JSON.stringify(v) });
    };
    add("estateUuid (authed)", row.id);
    add("estateCode (authed)", estateCode);
    add("ownerships (authed)", row.ownerships);
    add("archiveStatus (authed)", row.archiveStatus);
    add("adviserIds (authed)", row.adviserIds);
    add("یادداشت مشاور (authed)", row.note);

    const patch: Record<string, unknown> = {};
    const newJson = JSON.stringify(arr);
    if (newJson !== target.detailsJson) { patch.detailsJson = newJson; }
    else { alreadyPatched++; }
    if (!target.title && row.title) patch.title = String(row.title);
    if (Object.keys(patch).length > 0) {
      patch.updatedAt = new Date();
      await db.propertyRecord.update({ where: { id: target.id }, data: patch as never });
      patched++;
    }
  }

  const inDb = await db.propertyRecord.count({
    where: { tenantId: "kalanshahr", detailsJson: { contains: "ownerships (authed)" } },
  } as never) as number;

  await db.auditLog.create({ data: {
    action: "KSH_ESTATE_POOL",
    actor: "GLM",
    detail: `restore:DIR-COUNCIL-VERIFY-2026-12-25 — pool=${all.length} · ownerships=${withOwnerships.length} · matched=${matched} · patched=${patched} · already=${alreadyPatched} · noMatch=${noMatch} · inDb=${inDb}`,
    createdAt: new Date(),
  } } as never);

  await Bun.write(OUT, JSON.stringify({
    directive: "DIR-COUNCIL-VERIFY-2026-12-25",
    at: new Date().toISOString(),
    regression: "ادغام ۱۴۰۵/۱۰/۱۴ ۰۰:۲۸ با سینک ۱۶:xx بازنویسی شد — این اجرا بازگردانی است",
    pool: { fetched: all.length, withOwnerships: withOwnerships.length },
    restore: { matched, patched, alreadyPatched, noMatch },
    inDb,
  }, null, 2));

  console.log(`═══ نتیجه: matched=${matched} · patched=${patched} · already=${alreadyPatched} · noMatch=${noMatch}`);
  console.log(`برچسب ownerships (authed) اکنون روی ${inDb} ردیف M1 کلانشهر حاضر است`);
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
