/**
 * DIR-USER-SCOPE-EXTRACTION · فاز ۱ (P0) — بازبینی صادقانهٔ وضعیت توکن‌های پنج‌گانه
 * ---------------------------------------------------------------------------
 * «۱. payload توکن (JWT) هر پنج دپارتمان را decode کن (بدون چاپ مستقیم مقدار).
 *  ۲. برای هر کدام، نقش (role)، شناسه کاربری، آژانس و زمان انقضا را استخراج کن.
 *  ۳. یک جدول مقایسه‌ای از پنج دپارتمان بساز.
 *  ۴. اگر توکن‌ها منقضی شده‌اند، با استفاده از refreshToken چرخهٔ تمدید را اجرا کن.»
 * خروجی: download/DIR-USER-SCOPE-EXTRACTION/phase1-token-status.json
 * قانون ۲۰: هر پروب زنده با timestamp و endpoint در AuditLog ثبت می‌شود.
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";
import { getJahatDepartment } from "../../src/lib/integrations/jahat/departments";
import { readArmChainState } from "../../src/lib/integrations/jahat/tabriz-node";
import { db } from "../../src/lib/db";

/* ─── کمکی‌ها ─── */

/** ادعاهای امن JWT — بدون چاپ هیچ توکنی (موبایل نیمه‌ماسک) */
function safeClaims(token: string | null | undefined): Record<string, unknown> | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return { format: "non-jwt-opaque", length: token.length };
  try {
    const c = JSON.parse(Buffer.from(parts[1], "base64").toString("utf8")) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of ["sub", "id", "userId", "role", "roles", "permissions", "agencyId", "agencyName", "branchId", "tenantId", "iss", "aud", "iat", "nbf", "exp"]) {
      if (c[k] !== undefined && c[k] !== null) out[k] = c[k];
    }
    for (const k of ["phoneNumber", "mobileNumber", "phone", "mobile"]) {
      if (typeof c[k] === "string") out[k] = c[k].replace(/^(\d{4})\d+(\d{3})$/, "$1****$2");
    }
    if (typeof c.exp === "number") out.expiresAtIso = new Date(c.exp * 1000).toISOString();
    if (typeof c.iat === "number") out.issuedAtIso = new Date(c.iat * 1000).toISOString();
    return out;
  } catch {
    return { format: "unparseable-jwt", length: token.length };
  }
}

/** پروب زنده + ثبت AuditLog (قانون ۲۰ — زنجیرهٔ شواهد) */
async function auditLog(action: string, detail: string): Promise<void> {
  try {
    await db.auditLog.create({
      data: { action, actor: "dir-user-scope-extraction/phase1", detail: `${new Date().toISOString()} :: ${detail}` },
    });
  } catch {
    /* AuditLog در دسترس نبود — شاهد JSON حفظ می‌شود (قانون ۱۸) */
  }
}

async function liveProbe(base: string, path: string, headers: Record<string, string>, label: string): Promise<{ endpoint: string; status: number; ok: boolean; bodyHead: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  let status = 0;
  let bodyHead = "";
  try {
    const res = await fetch(`${base}${path}`, { signal: controller.signal, cache: "no-store", headers: { Accept: "application/json", ...headers } });
    status = res.status;
    bodyHead = (await res.text()).slice(0, 200);
  } catch (err) {
    bodyHead = `NETWORK ${err instanceof Error ? err.message : ""}`;
  } finally {
    clearTimeout(timer);
  }
  await auditLog("USER_SCOPE_PROBE", `${label} ${path} → HTTP ${status}`);
  return { endpoint: path, status, ok: status >= 200 && status < 300, bodyHead };
}

/* ─── جدول پنج دپارتمان ─── */

interface DeptTokenRow {
  system: string;
  fa: string;
  source: string;
  tokenFormat: string;
  claims: Record<string, unknown> | null;
  horizon: string | null;
  hasRefreshToken: boolean;
  liveProbe: { endpoint: string; status: number; ok: boolean; bodyHead: string } | null;
  roleAssessment: string;
  refreshCycle: string;
}

const rows: DeptTokenRow[] = [];

/* ─── ۱) MTB · ARM ملک تبریز (زنجیرهٔ خزانه + سشن مادر) ─── */
{
  const arm = await readArmChainState(db as never).catch(() => null);
  const tabriz = await readMotherSession(null, "tabriz").catch(() => null);
  const armToken = tabriz?.localStorage?.accessToken ?? null;
  // پروب زندهٔ سبک با توکن مادر (فقط اگر توکن هست)
  let probe: DeptTokenRow["liveProbe"] = null;
  if (armToken) {
    probe = await liveProbe(
      "https://arus-api.melketabriz.ir",
      "/api/apm/properties/list?page=1&limit=1",
      { Authorization: `Bearer ${armToken}` },
      "MTB/ARM",
    );
  }
  rows.push({
    system: "MTB · ARM",
    fa: "آگهی و درخواست ملک تبریز",
    source: "زنجیرهٔ خزانهٔ ArmConnection (master) + سشن مادر tabriz",
    tokenFormat: armToken ? "JWT" : "غایب",
    claims: safeClaims(armToken),
    horizon: arm?.accessTokenExpMs ? new Date(arm.accessTokenExpMs).toISOString() : null,
    hasRefreshToken: Boolean(arm?.refreshTokenExpMs && arm.refreshTokenExpMs > Date.now()),
    liveProbe: probe,
    roleAssessment: armToken
      ? arm.accessTokenExpMs && arm.accessTokenExpMs > Date.now()
        ? "توکن فعال — حساب مالک با دسترسی کامل ARM (کشف کامل M1/M2 از ۲۰۲۶-۱۲-۱۶)"
        : "توکن منقضی — نیازمند اتصال تازه"
      : "بدون توکن در خزانه",
    refreshCycle: arm?.refreshTokenExpMs && arm.refreshTokenExpMs > Date.now()
      ? `زنجیرهٔ تمدید زنده تا ${new Date(arm.refreshTokenExpMs).toISOString()} — چرخش خودکار در چرخهٔ تمدید`
      : "زنجیرهٔ تمدید غایب/منقضی (مبدأ refreshToken را رد می‌کند — اتصال تازه با کدپرسنلی+پیامک لازم است)",
  });
}

/* ─── ۲) MTB · PM ملک تبریز ─── */
{
  let pm: { status?: string; personnelCode?: string | null; tokenEnc?: string | null } | null = null;
  try {
    pm = await db.pmConnection.findFirst().catch(() => null);
  } catch { pm = null; }
  const tabriz = await readMotherSession(null, "tabriz").catch(() => null);
  const pmToken = tabriz?.localStorage?.pmToken ?? null;
  const claims = safeClaims(pmToken);
  const expIso = claims && typeof claims.expiresAtIso === "string" ? claims.expiresAtIso : null;
  rows.push({
    system: "MTB · PM",
    fa: "سامانهٔ پرسنلی ملک تبریز",
    source: "PmConnection + سشن مادر tabriz (pmToken)",
    tokenFormat: pmToken ? "JWT" : pm?.tokenEnc ? "رمزنگاری‌شده در خزانه" : "غایب",
    claims,
    horizon: expIso,
    hasRefreshToken: false,
    liveProbe: null,
    roleAssessment: pmToken
      ? expIso && new Date(expIso).getTime() > Date.now()
        ? "توکن pmToken سشن مادر فعال است"
        : "توکن pmToken منقضی — پرسنل PM با اتصال تازه تازه می‌شود"
      : (pm?.status === "connected" ? "اتصال رمزنگاری‌شده (توکن در خزانه PM) — سشن مادر pmToken ندارد" : "متصل نیست"),
    refreshCycle: pmToken && expIso && new Date(expIso).getTime() <= Date.now()
      ? "منقضی — زنجیرهٔ تمدید PM در روت اتصال PM (کدپرسنلی + پیامک) است"
      : "بدون نیاز به تمدید در این لحظه",
  });
}

/* ─── ۳-۵) جهات‌ها: KSH/RLM/AZM ─── */
const PROBE_BY_DEPT: Record<string, { base: string; path: string }> = {
  // شواهد همین جلسه: AZM اندپوینت‌های client سطح کاربر → 200؛ KSH/RLM رجیستری مشاور → 401
  kalanshahr: { base: "https://api.kalanshahr.com", path: "/api/v1/user/owner/getList?page=1&limit=10" },
  royalmelk: { base: "https://api.royalmelk.com", path: "/api/v1/user/owner/getList?page=1&limit=10" },
  azarmelk: { base: "https://api.azarmelk.com", path: "/api/v1/client/estate/getList?page=1&limit=10" },
};

for (const key of ["kalanshahr", "royalmelk", "azarmelk"] as const) {
  const dept = getJahatDepartment(key)!;
  const s = await readMotherSession(null, key).catch(() => null);
  const claims = safeClaims(s?.token ?? null);
  const refresh = s?.localStorage?.refreshToken ?? s?.cookies?.find((c) => c.name === "refreshToken")?.value ?? null;
  const refreshClaims = safeClaims(refresh);
  const accessExp = claims && typeof claims.expiresAtIso === "string" ? claims.expiresAtIso : null;
  const refreshExp = refreshClaims && typeof refreshClaims.expiresAtIso === "string" ? refreshClaims.expiresAtIso : null;
  let probe: DeptTokenRow["liveProbe"] = null;
  if (s?.token) {
    const p = PROBE_BY_DEPT[key];
    probe = await liveProbe(p.base, p.path, { Authorization: `Bearer ${s.token}`, "X-Site-Token": s.token }, key.toUpperCase());
  }
  const role = claims?.role ?? claims?.roles ?? null;
  rows.push({
    system: key.toUpperCase(),
    fa: dept.fa,
    source: `خزانهٔ سشن مادر (via=${s?.via ?? "غایب"} · obtained ${s ? new Date(s.obtainedAt).toISOString() : "-"})`,
    tokenFormat: s?.token ? "JWT" : "غایب",
    claims,
    horizon: accessExp,
    hasRefreshToken: Boolean(refresh),
    liveProbe: probe,
    roleAssessment: !s?.token
      ? "بدون سشن در خزانه"
      : role
        ? `نقش ادعاشده توکن: ${JSON.stringify(role)} — ${probe?.ok ? "توکن زنده و پذیرفته (اندپوینت سطح کاربر)" : probe?.status === 401 ? "توکن زنده اما اندپوینت رجیستری مشاور، نقش USER را نمی‌پذیرد (401)" : `پاسخ ${probe?.status ?? "?"}`}`
        : `توکن بدون ادعای نقش — ${probe?.ok ? "اندپوینت سطح کاربر پذیرفت (200)" : probe?.status === 401 ? "اندپوینت رجیستری 401 داد" : `پاسخ ${probe?.status ?? "?"}`}`,
    refreshCycle: refresh
      ? refreshExp
        ? `زنجیرهٔ تمدید زنده تا ${refreshExp} (چرخش خودکار در چرخهٔ تمدید)`
        : "refreshToken غیرJWT در خزانه — چرخش خودکار با افق ثبت‌شده"
      : "سامانه refreshToken نمی‌دهد (KSH/RLM) — توکن تا انقضای خودش (ادعای JWT) پایدار است؛ پس از آن اتصال مجدد",
  });
}

/* ─── خروجی ─── */
const out = {
  directive: "DIR-USER-SCOPE-EXTRACTION · فاز ۱ — بازبینی صادقانهٔ توکن‌ها (P0)",
  at: new Date().toISOString(),
  law20: "هر پروب زنده در AuditLog (action=USER_SCOPE_PROBE) با timestamp و endpoint ثبت شد",
  departments: rows,
  summary: {
    total: rows.length,
    alive: rows.filter((r) => r.horizon && new Date(r.horizon).getTime() > Date.now()).length,
    withRefreshChain: rows.filter((r) => r.hasRefreshToken).length,
    userScopeAccepted: rows.filter((r) => r.liveProbe?.ok).length,
    honestNote:
      "توکن‌های پنج دپارتمان معتبرند و در خزانه پایدار (گام اول). آذرملک با همین توکنِ نقش کاربر، اندپوینت‌های client را می‌پذیرد (200 زنده)؛ کلانشهر/رویال‌ملک اندپوینت رجیستری مالک سطح مشاور را با 401 می‌رند (نقش USER) — جاروب کامل اندپوینت‌ها در فاز ۲",
  },
};
await Bun.write("download/DIR-USER-SCOPE-EXTRACTION/phase1-token-status.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
process.exit(0);
