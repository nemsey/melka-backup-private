// probe-detail.cjs — آیا جزئیات عمومی آگهی (v2 estate/{uuid} / v1 estate/get) اطلاعات مالک دارد؟
const V2 = "https://api.kalanshahr.com";
const V1 = "https://api.azarmelk.com";

(async () => {
  // ۱) v2 — یک آگهی از جست‌وجو، سپس جزئیاتش
  const sr = await (await fetch(`${V2}/api/v1/public/estate/search?page=1&limit=1`)).json();
  const row = sr.data[0];
  console.log("v2 search row[0] id:", row.id, "estateCode:", row.estateCode);
  console.log("v2 customFields:", JSON.stringify(row.customFields ?? null).slice(0, 600));
  const dr = await (await fetch(`${V2}/api/v1/public/estate/${row.id}`)).json();
  const detail = dr.data ?? dr;
  if (detail && typeof detail === "object") {
    console.log("v2 detail keys:", Object.keys(detail).join(","));
    const ownerish = {};
    for (const k of Object.keys(detail)) if (/owner|customer|client|user|phone|mobile|contact|requester/i.test(k)) ownerish[k] = detail[k];
    console.log("v2 detail owner-ish:", JSON.stringify(ownerish).slice(0, 800));
    if (detail.customFields) console.log("v2 detail customFields:", JSON.stringify(detail.customFields).slice(0, 800));
    if (detail.advisers) console.log("v2 detail advisers:", JSON.stringify(detail.advisers).slice(0, 400));
  }
  // ۲) v1 — جزئیات آذرملک
  const lr = await (await fetch(`${V1}/api/v1/client/estate/getList?page=1&limit=1`)).json();
  const r1 = lr.data[0];
  console.log("\nv1 list row[0] id:", r1.id, "estateCode:", r1.estateCode);
  const d1r = await (await fetch(`${V1}/api/v1/client/estate/get?id=${r1.id}`)).json();
  const d1 = d1r.data ?? d1r;
  if (d1 && typeof d1 === "object") {
    console.log("v1 detail keys:", Object.keys(d1).join(","));
    const ownerish = {};
    for (const k of Object.keys(d1)) if (/owner|customer|client|user|phone|mobile|contact|requester/i.test(k)) ownerish[k] = d1[k];
    console.log("v1 detail owner-ish:", JSON.stringify(ownerish).slice(0, 800));
    if (d1.adviser) console.log("v1 detail adviser:", JSON.stringify(d1.adviser).slice(0, 400));
    // customFields?
    const cfKeys = Object.keys(d1).filter(k => /custom|field|extra/i.test(k));
    if (cfKeys.length) console.log("v1 custom field containers:", cfKeys.join(","), JSON.stringify(Object.fromEntries(cfKeys.map(k => [k, d1[k]]))).slice(0, 800));
  }
})();
