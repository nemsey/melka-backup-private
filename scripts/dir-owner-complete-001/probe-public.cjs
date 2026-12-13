// probe-public.cjs — کاوش زندهٔ اندپوینت‌های عمومی دپارتمان‌های سه‌گانه (بدون احراز)
// بررسی: آیا ردیف آگهی عمومی اطلاعات مالک دارد؟ آیا فهرست درخواست عمومی هست؟
const DEPTS = [
  { key: "kalanshahr", fa: "کلانشهر", api: "https://api.kalanshahr.com", dialect: "v2" },
  { key: "royalmelk", fa: "رویال‌ملک", api: "https://api.royalmelk.com", dialect: "v2" },
  { key: "azarmelk", fa: "آذرملک", api: "https://api.azarmelk.com", dialect: "v1" },
];

async function get(url, headers = {}) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 20000);
  try {
    const res = await fetch(url, { signal: c.signal, cache: "no-store", headers: { Accept: "application/json", ...headers } });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, textLen: text.length, text: text.slice(0, 300) };
  } catch (e) {
    return { status: 0, json: null, textLen: 0, text: String(e.message) };
  } finally { clearTimeout(t); }
}

(async () => {
  for (const d of DEPTS) {
    console.log("\n================ " + d.fa + " (" + d.key + " · " + d.dialect + ") ================");
    // ۱) یک صفحهٔ فهرست آگهی عمومی — کلیدهای هر ردیف
    if (d.dialect === "v2") {
      const r = await get(`${d.api}/api/v1/public/estate/search?page=1&limit=3`);
      console.log("estate/search:", r.status, r.json?.meta ? JSON.stringify(r.json.meta) : r.text);
      if (Array.isArray(r.json?.data) && r.json.data[0]) {
        const row = r.json.data[0];
        console.log("row keys:", Object.keys(row).join(","));
        // دنبال فیلدهای مالک/تماس
        const ownerish = {};
        for (const k of Object.keys(row)) if (/owner|customer|client|user|phone|mobile|contact/i.test(k)) ownerish[k] = row[k];
        console.log("owner-ish fields:", JSON.stringify(ownerish).slice(0, 500));
        if (row.advisers) console.log("advisers[0]:", JSON.stringify(row.advisers[0]).slice(0, 300));
      }
    } else {
      const r = await get(`${d.api}/api/v1/client/estate/getList?page=1&limit=3`);
      console.log("estate/getList:", r.status, r.text);
      if (Array.isArray(r.json?.data) && r.json.data[0]) {
        const row = r.json.data[0];
        console.log("row keys:", Object.keys(row).join(","));
        const ownerish = {};
        for (const k of Object.keys(row)) if (/owner|customer|client|user|phone|mobile|contact|requester/i.test(k)) ownerish[k] = row[k];
        console.log("owner-ish fields:", JSON.stringify(ownerish).slice(0, 500));
        if (row.adviser) console.log("adviser:", JSON.stringify(row.adviser).slice(0, 300));
      }
    }
    // ۲) آیا فهرست درخواست عمومی هست؟ (کاندیدهای بدون احراز)
    const candidates = d.dialect === "v2"
      ? ["/api/v1/public/request/getList", "/api/v1/public/estate/getRequestList", "/api/v1/public/request/list"]
      : ["/api/v1/client/request/getList", "/api/v1/client/estate/getRequestList", "/api/v1/client/request/list"];
    for (const p of candidates) {
      const r = await get(`${d.api}${p}?page=1&limit=2`);
      console.log(`CANDIDATE ${p}: HTTP ${r.status} — ${r.json ? (r.json.message || "(data)") : r.text.slice(0, 80)}`);
    }
  }
})();
