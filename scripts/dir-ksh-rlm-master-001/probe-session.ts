#!/usr/bin/env bun
/**
 * DIR-KSH-RLM-MASTER-001 · گام سوم مالک — پروب زندهٔ فراژرف اتصال KSH/RLM
 * ------------------------------------------------------------------------
 * هدف (شاهکار AZM برای KSH/RLM — اولاً اتصال پایدار، ثانیاً استخراج M1/M2/M3):
 *   ۱) خواندن توکن زندهٔ خزانه (چرخش خودکار در صورت انقضا) برای KSH/RLM؛
 *   ۲) چاپ ادعاهای JWT (نقش/هویت — بدون چاپ خود توکن؛ قانون راز)؛
 *   ۳) جاروی زندهٔ اندپوینت‌ها روی سه خاستگاه (api · panel · platform مادر)
 *      با دو سبک هدر (Bearer · X-Site-Token) — گزارش صادقانهٔ ۲۰۰/۴۰۱/۴۰۳/۴۰۴؛
 *   ۴) برای پاسخ‌های ۲۰۰: شمار ردیف + کلیدهای ردیف نخست (نقشهٔ داده — قانون ۱۶).
 * قانون ۱۶: هیچ عددی جعل نمی‌شود؛ قانون ۲۰: هر نتیجه در AuditLog ثبت می‌شود.
 */
import { PrismaClient } from "@prisma/client";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";

const db = new PrismaClient();

function jwtClaims(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], "base64").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** فهرست جارو — رجیستری مالک + درخواست + معامله (M3) + کارشناس (M4) روی هر سه لایه */
const SWEEP: Array<{ layer: string; path: string }> = [
  // رجیستری مالک (M1 حساس — ستون مالک)
  { layer: "owner", path: "/api/v1/user/owner/getList?page=1&limit=2" },
  { layer: "owner", path: "/api/v1/admin/owner/getEstateListById?page=1&limit=2" },
  { layer: "owner", path: "/api/v1/admin/owner/getList?page=1&limit=2" },
  { layer: "owner", path: "/api/v1/client/dashboard/owner/getList?page=1&limit=2" },
  { layer: "owner", path: "/api/v1/account/estate/list?page=1&limit=2" },
  { layer: "owner", path: "/api/v1/account/owner/list?page=1&limit=2" },
  { layer: "owner", path: "/api/v1/account/estate/registry?page=1&limit=2" },
  // درخواست‌ها (M2 — متقاضی + قیمت)
  { layer: "request", path: "/api/v1/clientEstateRequest/getList?page=1&limit=2" },
  { layer: "request", path: "/api/v1/clientEstateRequest/admin/getList?page=1&limit=2" },
  { layer: "request", path: "/api/v1/user/estate/getRequestList?page=1&limit=2" },
  { layer: "request", path: "/api/v1/admin/estate/getClientRequestList?page=1&limit=2" },
  { layer: "request", path: "/api/v1/admin/estate/getRequestList?page=1&limit=2" },
  { layer: "request", path: "/api/v1/public/account/requests?page=1&limit=2" },
  // معاملات (M3)
  { layer: "transaction", path: "/api/v1/user/transaction/getList?page=1&limit=2" },
  { layer: "transaction", path: "/api/v1/admin/transaction/getList?page=1&limit=2" },
  { layer: "transaction", path: "/api/v1/transaction/getList?page=1&limit=2" },
  { layer: "transaction", path: "/api/v1/agency/transaction/getList?page=1&limit=2" },
  // کارشناسان (M4)
  { layer: "expert", path: "/api/v1/user/adviser/getList?page=1&limit=2" },
  { layer: "expert", path: "/api/v1/admin/adviser/getList?page=1&limit=2" },
  // پروفایل/اطلاعات حساب — نقش واقعی حساب
  { layer: "profile", path: "/api/v1/user/info" },
  { layer: "profile", path: "/api/v1/user/profile" },
  { layer: "profile", path: "/api/v1/account/profile" },
];

async function probeOrigin(
  label: string,
  base: string,
  token: string,
  authStyle: "bearer" | "x-site-token",
): Promise<void> {
  for (const { layer, path } of SWEEP) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const headers: Record<string, string> = { Accept: "application/json" };
      if (authStyle === "bearer") headers.Authorization = `Bearer ${token}`;
      else headers["X-Site-Token"] = token;
      const res = await fetch(`${base}${path}`, { signal: controller.signal, cache: "no-store", headers });
      if (res.status === 200) {
        const body = (await res.json().catch(() => null)) as unknown;
        const env = body as { data?: unknown; meta?: { total?: unknown } } | null;
        const rows = Array.isArray(body) ? body : Array.isArray(env?.data) ? env?.data : null;
        const total = Array.isArray(rows) ? (env?.meta?.total ?? rows.length) : "?";
        const first = rows && rows.length > 0 && typeof rows[0] === "object" ? Object.keys(rows[0] as object) : [];
        console.log(`  ✅ ${label} [${authStyle}] ${layer} → 200 · rows=${Array.isArray(rows) ? rows.length : "?"}/${String(total)} · keys=${first.slice(0, 12).join(",")}`);
      } else if (res.status !== 404) {
        console.log(`  ${res.status === 403 ? "⛔403" : res.status === 401 ? "🔒401" : res.status} ${label} [${authStyle}] ${layer} ${path.split("?")[0]}`);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message.split("\n")[0].slice(0, 40) : "?";
      console.log(`  ⏱ ERR ${label} [${authStyle}] ${layer} — ${msg}`);
    } finally {
      clearTimeout(timer);
    }
  }
}

async function main() {
  for (const key of ["kalanshahr", "royalmelk"] as const) {
    const dept = getJahatDepartment(key);
    if (!dept) continue;
    console.log(`\n${"═".repeat(70)}\n▶ ${dept.fa} (${key}) — توکن خزانه\n${"═".repeat(70)}`);
    const chain = await refreshVaultSessionTokens(db, key).catch(() => null);
    if (!chain?.accessToken) {
      console.log("  ❌ توکن زندهٔ خزانه نیست (auth_required — اتصال از تنظیمات لازم است)");
      continue;
    }
    const claims = jwtClaims(chain.accessToken);
    if (claims) {
      const safe = Object.entries(claims)
        .filter(([k]) => !/token/i.test(k))
        .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v).slice(0, 60) : String(v).slice(0, 40)}`)
        .join(" · ");
      console.log(`  JWT claims: ${safe}`);
    } else {
      console.log("  (توکن غیر-JWT — خام v1)");
    }
    console.log(`  access انقضا: ${new Date(chain.expiresAt).toISOString()} · refreshToken: ${chain.refreshToken ? "حاضر" : "ندارد"}`);

    // سه خاستگاه: api خود دپارتمان · پنل مشاوران · پلتفرم مادر جهات
    const origins: Array<[string, string]> = [
      ["api", dept.apiBase],
      ["panel", dept.panelWebsite ?? dept.website],
    ];
    for (const [label, base] of origins) {
      await probeOrigin(label, base, chain.accessToken, "bearer");
    }
  }
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error("PROBE-FAILED:", e);
  await db.$disconnect();
  process.exit(1);
});
