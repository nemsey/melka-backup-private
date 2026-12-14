/**
 * DIR-DEPT-OWNER-DEEP-001 — پروب ۱۰: جاروی کامل اندپوینت‌های v2 (KSH/RLM)
 * کدام مسیرها وجود دارند؟ (۴۰۴ = نیست · ۴۰۰/۴۰۱ = هست و احراز می‌خواهد)
 */
const SITES = [
  { key: "KSH", base: "https://api.kalanshahr.com" },
  { key: "RLM", base: "https://api.royalmelk.com" },
];

const CANDIDATE_PATHS = [
  // user/* (پنل مشاور/کاربر — مسیر رسمی DIR-MASTER-TOUCH)
  "/api/v1/user/owner/getList?page=1&limit=2",
  "/api/v1/user/estate/getList?page=1&limit=2",
  "/api/v1/user/estate/getRequestList?page=1&limit=2",
  "/api/v1/user/request/getList?page=1&limit=2",
  "/api/v1/user/customer/getList?page=1&limit=2",
  "/api/v1/user/info",
  "/api/v1/user/profile",
  // admin/*
  "/api/v1/admin/owner/getList?page=1&limit=2",
  "/api/v1/admin/estate/getRequestList?page=1&limit=2",
  "/api/v1/admin/estate/getList?page=1&limit=2",
  "/api/v1/admin/customer/getList?page=1&limit=2",
  // crm/*
  "/api/v1/crm/customer/getList?page=1&limit=2",
  "/api/v1/crm/customer/getCustomerAndOwnerList?page=1&limit=2",
  "/api/v1/crm/customer/getEstateRequestList?page=1&limit=2",
  // dashboard/*
  "/api/v1/dashboard/owner/getList?page=1&limit=2",
  "/api/v1/dashboard/estate/getRequestList?page=1&limit=2",
  // account/* (قدیمی)
  "/api/v1/account/estate/list?page=1&limit=2",
  "/api/v1/account/request/list?page=1&limit=2",
  "/api/v1/account/owner/list?page=1&limit=2",
  // public/account/* (سایت عمومی)
  "/api/v1/public/account/estate/search?page=1&limit=2",
  "/api/v1/public/account/requests?page=1&limit=2",
  "/api/v1/public/account/username",
  // realtor/advisor پنل‌ها
  "/api/v1/realtor/estate/getList?page=1&limit=2",
  "/api/v1/adviser/estate/getList?page=1&limit=2",
  "/api/v1/personnel/getList?page=1&limit=2",
];

async function main() {
  for (const site of SITES) {
    console.log(`\n${"═".repeat(60)}\n▶ ${site.key} — ${site.base}\n${"═".repeat(60)}`);
    for (const p of CANDIDATE_PATHS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch(`${site.base}${p}`, { signal: controller.signal, cache: "no-store", headers: { Accept: "application/json" } });
        const text = (await res.text()).slice(0, 130);
        if (res.status !== 404) {
          console.log(`  [${res.status}] ${p.split("?")[0]} → ${text.replace(/\s+/g, " ")}`);
        }
      } catch {
        /* بی‌پاسخ */
      } finally {
        clearTimeout(timer);
      }
    }
    console.log("  (۴۰۴ها حذف شدند — فقط مسیرهای موجود بالا)");
  }
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
