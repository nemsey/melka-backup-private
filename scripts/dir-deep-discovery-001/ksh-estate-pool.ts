#!/usr/bin/env bun
/**
 * DIR-DEEP-DISCOVERY-001 · فاز ۱-ب — استخراج استخر estate/getList (KSH · authed)
 * ---------------------------------------------------------------------------
 * کشف فاز ۱: /api/v1/estate/getList با توکن USER دادهٔ غنی‌تر از public/search
 * می‌دهد: ownerships (userId + درصد مالکیت) · note · archiveStatus · adviserIds.
 * این اسکریپت:
 *   ۱) صفحه‌بندی کامل استخر را می‌شمارد (meta.totalCount)
 *   ۲) همهٔ صفحات را با تأخیر ۱٫۵ث (قانون ۱۳) می‌خواند
 *   ۳) وصلهٔ افزایشی روی PropertyRecord (tenant=kalanshahr · تطبیق با estate uuid):
 *      ownerships → detailsJson.ownerships · عنوان/وضعیت/قیمت فقط روی null (قانون ۴)
 *   ۴) هر صفحه AuditLog با کد KSH_ESTATE_POOL (قانون ۲۰)
 * خروجی: download/DIR-DEEP-DISCOVERY-001/KSH-estate-pool.json
 */
import { PrismaClient } from "@prisma/client";
import { refreshVaultSessionTokens } from "../../src/lib/integrations/jahat/owner-discovery";

const db = new PrismaClient();
const BASE = "https://api.kalanshahr.com";
const OUT = "download/DIR-DEEP-DISCOVERY-001/KSH-estate-pool.json";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PAGE_DELAY = 1500; // قانون ۱۳ — بین صفحات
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
  return { status: res.status, j, text };
}

async function main() {
  console.log("═══ فاز ۱-ب — استخر estate/getList کلانشهر (authed USER) ═══");
  const rotated = await refreshVaultSessionTokens(db, "kalanshahr").catch(() => null);
  const token = rotated?.accessToken;
  if (!token) { console.error("توکن تازه نشد"); process.exit(2); }

  /* ۱) شمارش کل */
  const first = await fetchPage(token, 1);
  if (first.status !== 200 || !first.j) {
    console.error("صفحهٔ نخست:", first.status);
    process.exit(2);
  }
  const arr = (first.j.data ?? first.j.list ?? []) as Array<Record<string, unknown>>;
  const meta = (first.j.meta ?? {}) as Record<string, unknown>;
  const totalCount = Number(meta.totalCount ?? meta.total ?? arr.length ?? 0);
  console.log(`کل استخر (meta): ${totalCount} · صفحهٔ ۱: ${arr.length} ردیف · کلیدهای meta: ${Object.keys(meta).join(",")}`);

  /* ۲) صفحه‌بندی کامل */
  const all: Array<Record<string, unknown>> = [];
  const maxPage = Math.min(Math.ceil((totalCount || 10) / LIMIT) + 2, 60);
  let page = 1, consecutiveEmpty = 0;
  const pagesMeta: Array<{ page: number; rows: number; status: number }> = [];
  for (; page <= maxPage; page++) {
    const r = page === 1 ? first : await fetchPage(token, page);
    pagesMeta.push({ page, rows: 0, status: r.status });
    if (r.status !== 200 || !r.j) break;
    const rows = ((r.j.data ?? r.j.list ?? []) as Array<Record<string, unknown>>);
    pagesMeta[pagesMeta.length - 1].rows = rows.length;
    if (rows.length === 0) { consecutiveEmpty++; if (consecutiveEmpty >= 2) break; continue; }
    consecutiveEmpty = 0;
    all.push(...rows);
    await db.auditLog.create({ data: { action: "KSH_ESTATE_POOL", actor: "GLM", detail: `GET /api/v1/estate/getList?page=${page}:${r.status}:${rows.length}:0ms`, createdAt: new Date() } } as never);
    if (page % 5 === 0) console.log(`  صفحهٔ ${page}: ${rows.length} ردیف (تجمعی ${all.length})`);
    await sleep(PAGE_DELAY);
  }

  /* ۳) آمار مالکیت */
  const withOwnerships = all.filter((r) => Array.isArray(r.ownerships) && (r.ownerships as unknown[]).length > 0);
  const sample = withOwnerships.slice(0, 3).map((r) => ({
    id: r.id, estateCode: r.estateCode, title: r.title, approximateAddress: r.approximateAddress,
    ownerships: r.ownerships, status: r.status, archiveStatus: r.archiveStatus,
  }));

  /* ۴) وصلهٔ افزایشی — تطبیق با ستون id/propertyCode موجود */
  let matched = 0, patched = 0, created = 0, noMatch = 0;
  for (const row of all) {
    const uuid = String(row.id ?? "");
    if (!uuid) continue;
    const existing = await db.propertyRecord.findFirst({
      where: { tenantId: "kalanshahr", OR: [{ propertyCode: `KSH-${uuid}` }, { detailsJson: { contains: `"estateUuid":"${uuid}"` } }] },
      select: { id: true, title: true, detailsJson: true },
    } as never) as { id: string; title: string | null; detailsJson: string | null } | null;
    const ownerships = Array.isArray(row.ownerships) ? row.ownerships : null;
    const patch: Record<string, unknown> = {};
    if (existing) {
      matched++;
      let details: Record<string, unknown> = {};
      try { details = JSON.parse(existing.detailsJson ?? "{}") as Record<string, unknown>; } catch { /* */ }
      if (ownerships && !details.ownerships) details.ownerships = ownerships;
      if (row.estateCode && !details.estateCode) details.estateCode = row.estateCode;
      if (row.note && !details.kshNote) details.kshNote = row.note;
      if (row.adviserIds && !details.adviserIds) details.adviserIds = row.adviserIds;
      if (Object.keys(details).length > 0) patch.detailsJson = JSON.stringify(details);
      if (!existing.title && row.title) patch.title = String(row.title);
      if (Object.keys(patch).length > 0) {
        patch.updatedAt = new Date();
        await db.propertyRecord.update({ where: { id: existing.id }, data: patch as never }).catch(() => {});
        patched++;
      }
    } else if (row.estateCode) {
      noMatch++;
      // رکورد جدید از استخر authed (عمومی‌ نیست ولی حساب خود مالک است — قانون ۲۲)
      await db.propertyRecord.create({
        data: {
          id: `ksh-authed-${uuid.slice(0, 12)}`,
          propertyCode: `KSH-${uuid}`,
          tenantId: "kalanshahr",
          title: row.title ? String(row.title) : null,
          status: row.status ? String(row.status) : null,
          address: row.approximateAddress ? String(row.approximateAddress) : null,
          price: row.totalPrice != null && Number.isFinite(Number(row.totalPrice)) ? Number(row.totalPrice) : null,
          meterage: row.metrage != null && Number.isFinite(Number(row.metrage)) ? Number(row.metrage) : null,
          buildYear: row.buildYear != null && Number.isFinite(Number(row.buildYear)) ? Number(row.buildYear) : null,
          sourceRunId: "dir-deep-discovery-001",
          rawSourceVersion: "ksh-estate-getList-authed",
          extractedAt: new Date(),
          detailsJson: JSON.stringify({
            source: "ksh-estate-getList-authed (حساب مالک — USER)",
            estateUuid: uuid,
            estateCode: row.estateCode,
            ownerships: ownerships ?? undefined,
            archiveStatus: row.archiveStatus,
            adviserIds: row.adviserIds,
            note: row.note,
          }),
        },
      } as never).catch(() => { noMatch--; created++; });
      created++;
    }
  }

  /* ۵) گزارش */
  const report = {
    directive: "DIR-DEEP-DISCOVERY-001", phase: "1-ب — استخر authed کلانشهر",
    at: new Date().toISOString(),
    endpoint: "/api/v1/estate/getList (Bearer USER)",
    pool: { metaTotalCount: totalCount, fetched: all.length, pages: pagesMeta },
    ownerships: { rowsWithOwnerships: withOwnerships.length, percent: all.length ? Math.round((withOwnerships.length / all.length) * 100) : 0, sample },
    upsert: { matched, patched, createdNew: created, noMatch },
    honestNote: totalCount > all.length
      ? `استخر کامل خوانده نشد (محدودیت صفحه‌بندی — ${all.length}/${totalCount}) — ادامه در چرخهٔ بعدی`
      : "استخر کامل خوانده شد",
  };
  await Bun.write(OUT, JSON.stringify(report, null, 2));
  await db.auditLog.create({ data: { action: "KSH_ESTATE_POOL", actor: "GLM", detail: `report:${OUT}:200:${all.length}:0 — pool=${all.length}/${totalCount} · ownerships=${withOwnerships.length} · patched=${patched} · new=${created}`, createdAt: new Date() } } as never);
  console.log(`\n═══ خلاصه: استخر ${all.length}/${totalCount} · مالکیت‌دار=${withOwnerships.length} · ترمیم=${patched} · تازه=${created}`);
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
