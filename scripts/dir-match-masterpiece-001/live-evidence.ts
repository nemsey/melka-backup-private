/**
 * live-evidence.ts — گواه زندهٔ شاهکار تطبیق (DIR-MATCH-MASTERPIECE-001)
 * ---------------------------------------------------------------------------
 * خواندن فقط-خواندنی (بدون نوشتن) از DB تولیدی: buildSummary → کارت امتیاز
 * هر ملک مرتبط با درصد/سطح/عوامل — شاهد زندهٔ فرمان مالک روی دادهٔ واقعی.
 * اجرا: DATABASE_URL=file:/home/z/my-project/db/custom.db bun scripts/dir-match-masterpiece-001/live-evidence.ts
 */
import { buildSummary } from "../../src/lib/customer-follow/store";

const s = await buildSummary({ isOwner: true, personnelCode: "live-evidence" });
const withListings = s.cases.filter((c) => c.relatedListings.length > 0);
console.log(`cases=${s.cases.length} · withRelatedListings=${withListings.length}`);
for (const c of withListings.slice(0, 5)) {
  console.log(`\n— ${c.name ?? c.mobile} (سقف بودجه: ${c.priceLabel ?? "?"} · مناطق: ${c.regionLabel ?? "?"})`);
  for (const l of c.relatedListings) {
    const m = l.match;
    console.log(
      `  کدملک ${l.propertyCode} → ${m.percent}٪ (${m.level}) · پوشش ${Math.round(m.signalCoverage * 100)}٪ · تعدیل‌ها: ${m.modulations.map((x) => x.label).join("،") || "—"} · ${m.summary}`,
    );
    for (const f of m.factors) {
      console.log(`    · ${f.label}: ${f.points}/${f.weight} (${f.dataStatus === "exact" ? "واقعی" : "خنثی"}) — ${f.note}`);
    }
  }
}
if (withListings.length === 0) console.log("(هیچ پرونده‌ای با ملک مرتبط — دادهٔ زندهٔ فعلی بدون کاندیدا)");
