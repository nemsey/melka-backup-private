// PN-081 فاز ۱-ب(۲) — آزمون endpointهای پارامتر-الزامی با مقادیر واقعی
const BASE = "http://127.0.0.1:3000";
const fs = require("fs");

function masterCode() {
  for (const f of ["/home/z/my-project/.env.local", "/home/z/my-project/.env"]) {
    try {
      for (const line of fs.readFileSync(f, "utf8").split("\n")) {
        if (line.startsWith("MASTER_ACCESS_CODE=")) {
          const v = line.split("=")[1].trim().replace(/["']/g, "");
          if (v) return v;
        }
      }
    } catch (e) { /* skip */ }
  }
  throw new Error("MASTER_ACCESS_CODE not found");
}

async function main() {
  const { PrismaClient } = require("@prisma/client");
  const p = new PrismaClient();
  // یک کدآگهی واقعی با مالک + یک کددرخواست واقعی با متقاضی
  const listing = await p.propertyRecord.findFirst({ where: { ownerName: { not: null } }, select: { propertyCode: true, ownerName: true } });
  const request = await p.requestRecord.findFirst({ where: { customerName: { not: null } }, select: { id: true, requestCode: true, customerName: true } });
  const divarAd = await p.divarAd.findFirst({ select: { token: true } });
  await p.$disconnect();
  console.log("SAMPLE listing:", listing?.propertyCode, "request:", request?.requestCode, "divarToken:", divarAd?.token?.slice(0, 8) + "...");

  const loginRes = await fetch(`${BASE}/api/v1/auth/master-login`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ masterCode: masterCode() }),
  });
  const token = (await loginRes.json())?.token;
  const H = { authorization: `Bearer ${token}` };

  const probes = [];
  async function probe(ep, label) {
    const t0 = Date.now();
    const res = await fetch(`${BASE}${ep}`, { headers: H });
    const text = await res.text();
    let hint = "";
    try {
      const j = JSON.parse(text);
      if (j.results) hint = `results=${j.results.length}`;
      else if (Array.isArray(j.rows)) hint = `rows=${j.rows.length}`;
      else if (j.ok === true) hint = "ok:true";
      else if (j.ok === false) hint = `code=${j.code}`;
    } catch (e) { hint = "not-json"; }
    const entry = { label, ep, status: res.status, ms: Date.now() - t0, hint, body: text.slice(0, 250) };
    probes.push(entry);
    console.log(`${res.status === 200 ? "OK " : "FAIL"} ${res.status} ${ep} ${hint}`);
    return entry;
  }

  if (listing?.propertyCode) {
    await probe(`/api/v1/matching?listingCode=${listing.propertyCode}&limit=5`, "تطبیق با کدآگهی واقعی");
    await probe(`/api/v1/smart-matching/advice?listingCode=${listing.propertyCode}`, "مشاوره تطبیق با کدآگهی واقعی");
  }
  if (request?.requestCode) {
    await probe(`/api/v1/matching?requestId=${request.id}&limit=5`, "تطبیق با کددرخواست واقعی");
  }
  if (divarAd?.token) {
    await probe(`/api/v1/file-finder/advice?token=${divarAd.token}`, "مشاوره فایل‌یابی با توکن دیوار واقعی");
  }
  // customer-log با کددرخواست واقعی (برای کاشی مدیریت مشتری)
  if (request?.requestCode) {
    await probe(`/api/v1/customer-log?requestCode=${request.requestCode}`, "گزارش ثبت مشتری با کددرخواست");
  }
  fs.writeFileSync("/home/z/my-project/download/PN-081/api-probe-params.json", JSON.stringify({ at: new Date().toISOString(), probes }, null, 2));
}
main().catch((e) => { console.error("FATAL", e.message); process.exit(1); });
