/**
 * DIR-DEPT-OWNER-DEEP-001 — پروب ۷: پروب زندهٔ تمام اندپوینت‌های کشف‌شدهٔ باندل AZM + account/* هر سه سایت
 * بدون هدر (عمومی؟) · با هدر خالی · با توکن ساختگی — نقشهٔ دقیق احراز
 */
const AZM = "https://api.azarmelk.com";
const KSH = "https://api.kalanshahr.com";
const RLM = "https://api.royalmelk.com";

const AZM_ENDPOINTS = [
  "/api/v1/admin/owner/getList?page=1&limit=2",
  "/api/v1/admin/owner/get?id=1",
  "/api/v1/admin/estate/getRequestList?page=1&limit=2",
  "/api/v1/admin/estate/getOwnRequestList?page=1&limit=2",
  "/api/v1/crm/customer/getEstateRequestList?page=1&limit=2",
  "/api/v1/crm/customer/getCustomerAndOwnerList?page=1&limit=2",
  "/api/v1/crm/customer/getList?page=1&limit=2",
  "/api/v1/client/dashboard/owner/getList?page=1&limit=2",
  "/api/v1/client/dashboard/estate/getRequestList?page=1&limit=2",
  "/api/v1/client/estate/advisorContactLogs?page=1&limit=2",
  "/api/v1/client/dashboard/estate/getList?page=1&limit=2",
];

const V2_ACCOUNT_ENDPOINTS = [
  "estate/list",
  "estate/registry",
  "estate/requests",
  "requests",
  "request/list",
  "request/getList",
  "owner/list",
  "owner/getList",
  "estate/getList",
  "user/info",
];

async function probe(url: string, headers: Record<string, string>): Promise<{ status: number; body: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store", headers: { Accept: "application/json", ...headers } });
    const text = await res.text();
    return { status: res.status, body: text.slice(0, 220) };
  } catch (e) {
    return { status: -1, body: String(e).slice(0, 120) };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  console.log("═══ A) AZM — اندپوینت‌های کشف‌شده از باندل (بدون احراز) ═══");
  for (const ep of AZM_ENDPOINTS) {
    const r = await probe(`${AZM}${ep}`, {});
    console.log(`  [${r.status}] ${ep.split("?")[0]}`);
    console.log(`        → ${r.body.replace(/\s+/g, " ").slice(0, 160)}`);
  }

  console.log("\n═══ B) AZM — با authorization ساختگی (خطا دقیق؟) ═══");
  for (const ep of ["/api/v1/admin/owner/getList?page=1&limit=2", "/api/v1/crm/customer/getList?page=1&limit=2"]) {
    const r = await probe(`${AZM}${ep}`, { authorization: "Bearer fake-token-test" });
    console.log(`  [${r.status}] ${ep.split("?")[0]} → ${r.body.replace(/\s+/g, " ").slice(0, 160)}`);
  }

  console.log("\n═══ C) KSH/RLM — account/* بدون توکن ═══");
  for (const [key, base] of [["KSH", KSH], ["RLM", RLM]] as const) {
    for (const sub of V2_ACCOUNT_ENDPOINTS) {
      const r = await probe(`${base}/api/v1/public/account/${sub}?page=1&limit=2`, {});
      console.log(`  ${key} [${r.status}] account/${sub} → ${r.body.replace(/\s+/g, " ").slice(0, 120)}`);
    }
  }

  console.log("\n═══ D) KSH/RLM — user/login شکل (GET بدون بدنه) ═══");
  for (const [key, base] of [["KSH", KSH], ["RLM", RLM]] as const) {
    const r = await probe(`${base}/api/v1/user/login`, {});
    console.log(`  ${key} [${r.status}] POST-only → ${r.body.replace(/\s+/g, " ").slice(0, 140)}`);
  }
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
