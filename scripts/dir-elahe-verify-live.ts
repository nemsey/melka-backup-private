// dir-elahe-verify-live.ts — راستی‌آزمایی زندهٔ رفع سوگیری روی DB تولیدی
// همان مسیر روت معاملات: رکوردها + غنی‌سازی + رجیستری‌ها → enrichTransactionRows
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

function parseCreator(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as { creator?: { identifier?: { fullName?: unknown } } };
    const n = d?.creator?.identifier?.fullName;
    return typeof n === "string" && n.trim() !== "" ? n.trim() : null;
  } catch { return null; }
}

function parsePrimaryShare(sharesJson: string | null): string | null {
  if (!sharesJson) return null;
  try {
    const arr = JSON.parse(sharesJson) as Array<{ name?: unknown; role?: unknown }>;
    if (!Array.isArray(arr) || arr.length === 0) return null;
    const primary = arr.find((s) => s && typeof s === "object" && s.role === "primary");
    const chosen = primary ?? arr[0];
    const name = chosen && typeof chosen.name === "string" ? chosen.name.trim() : "";
    return name !== "" ? name : null;
  } catch { return null; }
}

async function main() {
  const txs = await db.transactionRecord.findMany({ select: { id: true, propertyCode: true, requestCode: true } });
  const codes = new Set(txs.map((t) => t.propertyCode).filter((c): c is string => !!c));
  const reqCodes = new Set(txs.map((t) => t.requestCode).filter((c): c is string => !!c));

  const [props, reqs, enrs] = await Promise.all([
    db.propertyRecord.findMany({ where: { propertyCode: { in: [...codes] } }, select: { propertyCode: true, ownerName: true } }),
    db.requestRecord.findMany({ where: { source: "arm", requestCode: { in: [...reqCodes] } }, select: { requestCode: true, actorName: true } }),
    db.transactionEnrichment.findMany({ select: { txId: true, rawInfoJson: true, realtorSharesJson: true } }),
  ]);
  const catalogByProp = new Map(props.map((p) => [p.propertyCode, p.ownerName?.trim() || null]));
  const catalogByReq = new Map(reqs.map((r) => [r.requestCode, r.actorName?.trim() || null]));
  const enrByTx = new Map(enrs.map((e) => [e.txId, e]));

  const ELAHE = "الهه عبدالهی";
  let total = 0, elaheProp = 0, elaheReq = 0;
  let srcCatalogProp = 0, srcCatalogReq = 0, srcRealtorProp = 0, srcRealtorReq = 0, srcNullProp = 0, srcNullReq = 0;
  // شبیه‌سازی رفتار قدیم (tx-creator) برای مقایسهٔ پیش/پس
  let elahePropOld = 0, elaheReqOld = 0;

  for (const t of txs) {
    total += 1;
    const enr = enrByTx.get(t.id);
    const catalogProp = t.propertyCode ? catalogByProp.get(t.propertyCode) ?? null : null;
    const catalogReq = t.requestCode ? catalogByReq.get(t.requestCode) ?? null : null;
    const realtor = enr ? parsePrimaryShare(enr.realtorSharesJson) : null;
    const creator = enr ? parseCreator(enr.rawInfoJson) : null;

    // نردبان جدید
    const newProp = catalogProp || realtor || null;
    const newReq = catalogReq || realtor || null;
    if (catalogProp) srcCatalogProp += 1; else if (realtor) srcRealtorProp += 1; else srcNullProp += 1;
    if (catalogReq) srcCatalogReq += 1; else if (realtor) srcRealtorReq += 1; else srcNullReq += 1;
    if (newProp === ELAHE) elaheProp += 1;
    if (newReq === ELAHE) elaheReq += 1;

    // رفتار قدیم (tx-creator fallback)
    const oldProp = catalogProp || creator || null;
    const oldReq = catalogReq || creator || null;
    if (oldProp === ELAHE) elahePropOld += 1;
    if (oldReq === ELAHE) elaheReqOld += 1;
  }

  console.log(`کل معاملات: ${total}`);
  console.log(`── رفتار قدیم (tx-creator): الهه زیر ${elahePropOld} کدملک و ${elaheReqOld} کددرخواست`);
  console.log(`── نردبان جدید:            الهه زیر ${elaheProp} کدملک و ${elaheReq} کددرخواست`);
  console.log(`── منبع کدملک:  catalog=${srcCatalogProp} · tx-realtor=${srcRealtorProp} · null=${srcNullProp}`);
  console.log(`── منبع کددرخواست: catalog=${srcCatalogReq} · tx-realtor=${srcRealtorReq} · null=${srcNullReq}`);

  // چند نمونهٔ نمایشی از مشاوران معامله
  let shown = 0;
  for (const t of txs) {
    const enr = enrByTx.get(t.id);
    if (!enr) continue;
    const catalogProp = t.propertyCode ? catalogByProp.get(t.propertyCode) ?? null : null;
    const realtor = parsePrimaryShare(enr.realtorSharesJson);
    const creator = parseCreator(enr.rawInfoJson);
    if (!catalogProp && realtor && creator === ELAHE && shown < 5) {
      console.log(`  نمونه: کدملک ${t.propertyCode} → «مشاور معامله: ${realtor}» (قبلاً: «${creator}»)`);
      shown += 1;
    }
  }
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
