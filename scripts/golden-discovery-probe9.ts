/** golden-discovery-probe9.ts — جستجوی user/mobile در پاسخ get requestId */
const { readMotherSession } = await import("../src/lib/integrations/jahat/session-vault");
const sess = await readMotherSession(null, "kalanshahr");
const bearer = sess?.token ?? sess?.localStorage?.accessToken;
const H = { Authorization: "Bearer " + bearer, Accept: "application/json" };
const r2 = await fetch("https://api.kalanshahr.com/api/v1/clientEstateRequest/get?requestId=a2577b0e-48c6-40de-8b03-dbe7a0a3abea", { headers: H });
const j = await r2.json();
const s = JSON.stringify(j);
console.log("طول پاسخ:", s.length);
console.log("data keys:", Object.keys(j.data ?? {}));
if (j.data?.requestResult) {
  console.log("requestResult keys:", Object.keys(j.data.requestResult));
  for (const k of Object.keys(j.data.requestResult)) {
    const v = j.data.requestResult[k];
    if (v && typeof v === "object" && !Array.isArray(v)) {
      console.log(`  ${k}:`, JSON.stringify(v).slice(0, 400));
    }
  }
}
const phones = s.match(/09\d{9}/g);
console.log("موبایل‌ها در کل پاسخ:", phones ? [...new Set(phones)] : "هیچ");
const names = s.match(/firstName[^,]{0,60}/g);
console.log("firstName ها:", names?.slice(0, 5));
