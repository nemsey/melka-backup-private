/**
 * DIR-MKT-PUBLIC-004 — فاز ۰: کاوش ساختار سایت عمومی ملکتون از مسیر رله
 * ---------------------------------------------------------------------------
 * هدف: کشف صادقانهٔ منابع عمومی چهار فهرست (M1 آگهی · M2 درخواست ·
 * M3 معامله · M4 کارشناس) روی melketun.com بدون احراز هویت (قانون ۲۲).
 *
 * قانون ۱۳ (Stealth): ۱.۵ث بین هر دو صفحهٔ عمومی.
 * قانون ۱۶ (صداقت): هر مسیری که نبود صادقانه «نبود» ثبت می‌شود.
 * قانون ۲۰: هر فراخوانی در AuditLog با endpoint:status:row_count:duration_ms.
 */
import { PrismaClient } from "@prisma/client";
import { mktFetch } from "../../src/lib/integrations/melketun/mkt-relay-transport";
import { extractInertiaProps } from "../../src/lib/integrations/melketun/mkt-connector";

const db = new PrismaClient();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function audit(action: string, detail: Record<string, unknown>) {
  try {
    await (db as unknown as { auditLog: { create: (x: unknown) => Promise<unknown> } }).auditLog.create({
      data: { action, actor: "glm:dir-mkt-public-004", detail: JSON.stringify(detail).slice(0, 3000), tenantId: "melketun" },
    });
  } catch { /* بهترین-تلاش */ }
  console.log(`[AUDIT] ${action}: ${JSON.stringify(detail).slice(0, 400)}`);
}

/** یک URL عمومی را می‌آزماید و خلاصهٔ صادقانه برمی‌گرداند */
async function probeGet(path: string, label: string) {
  const url = `https://melketun.com${path}`;
  const t0 = Date.now();
  const res = await mktFetch(url, { headers: { Accept: "text/html", "User-Agent": UA } });
  const durationMs = Date.now() - t0;
  const props = extractInertiaProps(res.text);
  const topKeys = props ? Object.keys(props).slice(0, 25) : [];
  const summary = {
    endpoint: `GET ${path}`, status: res.status, duration_ms: durationMs, via: res.via,
    bytes: res.text.length, hasInertia: !!props, topKeys,
    networkError: res.networkError ?? undefined,
  };
  await audit("DIR_MKT_PUBLIC_004_PROBE", { label, ...summary });
  return { res, props, summary };
}

async function main() {
  console.log("═══ DIR-MKT-PUBLIC-004 فاز ۰ — کاوش منابع عمومی ملکتون (از مسیر رله) ═══");

  // ── ۱. M1: فهرست آگهی‌های عمومی تبریز ──
  const m1 = await probeGet("/adverts/Tabriz?page=1", "M1 فهرست آگهی عمومی");
  await sleep(1500);

  // شمار کل صفحات/آگهی از props فهرست (اگر باشد)
  let pagination: Record<string, unknown> | null = null;
  if (m1.props) {
    const s = JSON.stringify(m1.props);
    const mTotal = s.match(/"total"\s*:\s*(\d+)/);
    const mLast = s.match(/"last_page"\s*:\s*(\d+)/);
    pagination = {
      total: mTotal ? Number(mTotal[1]) : null,
      last_page: mLast ? Number(mLast[1]) : null,
    };
    console.log("M1 صفحه‌بندی (کشفی):", pagination);
  }

  // ── ۲. صفحات محتمل M2/M3/M4 (کشف صادقانه — هر مسیر آزموده می‌شود) ──
  const candidates: Array<[string, string]> = [
    ["/requests", "M2 کاتالوگ درخواست‌ها (عمومی؟)"],
    ["/requests/Tabriz", "M2 درخواست‌های تبریز (عمومی؟)"],
    ["/transactions", "M3 معاملات (عمومی؟)"],
    ["/sold", "M3 فروخته‌شده‌ها (عمومی؟)"],
    ["/consultants", "M4 کارشناسان (عمومی؟)"],
    ["/about", "M4 دربارهٔ ما/تماس (عمومی؟)"],
    ["/adverts/Tabriz?page=9999", "M1 صفحهٔ فرافکند (پایان فهرست؟)"],
  ];
  for (const [path, label] of candidates) {
    const r = await probeGet(path, label);
    // اگر صفحهٔ واقعی بود و ریدایرکت نبود، کلیدهای اینرسیا را گزارش کن
    if (r.res.status === 200 && r.props) {
      console.log(`  ✓ ${label} → کلیدها: ${r.summary.topKeys.join(", ")}`);
    }
    await sleep(1500);
  }

  // ── ۳. نمونهٔ صفحات جزئیات (کارشناس ثبت‌کننده از owner آبجکت — الگوی PN-055) ──
  if (m1.props && m1.res.status === 200) {
    const s = m1.res.text;
    const codeM = s.match(/ME\d{3,6}/);
    const ownerM = s.match(/&quot;owner&quot;:\{[^}]+\}/) ?? s.match(/"owner":\{[^}]+\}/);
    console.log("نمونهٔ کد آگهی در فهرست:", codeM?.[0] ?? "یافت نشد");
    console.log("آبجکت owner در فهرست:", ownerM?.[0]?.slice(0, 200) ?? "یافت نشد");
  }

  console.log("═══ پایان فاز ۰ ═══");
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error("خطای فاز ۰:", e);
  await audit("DIR_MKT_PUBLIC_004_PROBE_FATAL", { error: String(e).slice(0, 300) });
  await db.$disconnect();
  process.exit(1);
});
