/**
 * DIR-MKT-EXPAND-002 · گام سوم — پروب زندهٔ سامانهٔ ملکتون (Vtiger CRM · melketun.app):
 * ورود با حساب شخصی (یوزر+پسورد) و کشف ماژول‌های در دسترس (filing/potentials/specialists).
 * راز فقط از argv/env می‌آید — هرگز در لاگ چاپ نمی‌شود.
 * استفاده: MKT_CRM_USER=... MKT_CRM_PASS=... bun scripts/dir-mkt-expand-002/step3-mkt-probe.ts
 */
const BASE = "https://melketun.app";
const USER = process.env.MKT_CRM_USER ?? "";
const PASS = process.env.MKT_CRM_PASS ?? "";

class CookieJar {
  private jar = new Map<string, string>();
  absorb(res: Response): void {
    const rawList: string[] =
      typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : (res.headers.get("set-cookie") ?? "").split(/,(?=[^;]+=)/).filter(Boolean);
    for (const line of rawList) {
      const [pair] = line.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) this.jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
  }
  header(): string { return [...this.jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); }
  decoded(name: string): string {
    const v = this.jar.get(name);
    if (!v) return "";
    try { return decodeURIComponent(v); } catch { return v; }
  }
}

function unescapeHtml(s: string): string {
  return s.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

function extractInertiaProps(html: string): Record<string, unknown> | null {
  const m = html.match(/<div[^>]*id="app"[^>]*data-page="([^"]*)"/);
  if (!m) return null;
  try {
    const page = JSON.parse(unescapeHtml(m[1])) as { props?: Record<string, unknown>; component?: string };
    if (page.component?.startsWith("errors/")) return null;
    return page.props ?? null;
  } catch { return null; }
}

async function main(): Promise<void> {
  if (!USER || !PASS) { console.error("credentials not provided via env"); process.exit(1); }
  const jar = new CookieJar();
  const out: Array<{ step: string; status: number; note: string }> = [];

  // ۱) صفحهٔ ورود (CSRF)
  const loginPage = await fetch(`${BASE}/login`, { redirect: "follow", signal: AbortSignal.timeout(25_000) });
  jar.absorb(loginPage);
  out.push({ step: "GET /login", status: loginPage.status, note: `cookies=${[...jar.jar.keys()].join(",")}` });
  if (!loginPage.ok) { console.log(JSON.stringify(out, null, 2)); return; }

  // ۲) ورود
  const body = new URLSearchParams({ Username: USER, Password: PASS });
  const loginRes = await fetch(`${BASE}/login-store`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: jar.header(), "X-XSRF-TOKEN": jar.decoded("XSRF-TOKEN"), Accept: "application/json, text/html;q=0.9" },
    body, redirect: "manual", signal: AbortSignal.timeout(25_000),
  });
  jar.absorb(loginRes);
  out.push({ step: "POST /login-store", status: loginRes.status, note: loginRes.status === 302 || loginRes.status === 303 ? "302 موفق (الگوی Laravel)" : `redirect=${loginRes.headers.get("location") ?? "-"}` });

  // ۳) تأیید احراز
  const verify = await fetch(`${BASE}/dashboard`, { headers: { Cookie: jar.header() }, redirect: "manual", signal: AbortSignal.timeout(25_000) });
  out.push({ step: "GET /dashboard", status: verify.status, note: verify.status === 200 ? "احراز کامل" : "رد شد" });
  if (verify.status !== 200) { console.log(JSON.stringify(out, null, 2)); return; }

  // ۴) کشف ماژول‌ها — نمای‌های شناخته‌شده از تاریخ (PN-047) + عمومی‌ها
  const probes: Array<[string, string, string]> = [
    ["/Melketunfilingplus", "filings", "نمای خصوصی filing+ (آگهی + مالک)"],
    ["/Potentials", "potentials", "درخواست‌ها (Potentials)"],
    ["/Filing", "filings", "نمای Filing"],
    ["/Contacts", "contacts", "مخاطبین"],
    ["/specialists", "specialists", "کارشناسان CRM"],
    ["/myFilings", "myFilings", "آگهی‌های من (خصوصی کامل)"],
    ["/MelketunPublicFilingplus", "filings", "نمای عمومی همهٔ شعب"],
    ["/PublicPotentials", "potentials", "درخواست‌های عمومی"],
    ["/Dashboard", "dashboard", "داشبورد"],
  ];
  const moduleShapes: Array<{ path: string; propKey: string; label: string; status: number; rows: number; sampleKeys: string[]; sample: Record<string, unknown> | null }> = [];
  for (const [path, propKey, label] of probes) {
    try {
      const res = await fetch(`${BASE}${path}`, { headers: { Cookie: jar.header(), Accept: "text/html" }, redirect: "manual", signal: AbortSignal.timeout(25_000) });
      if (res.status !== 200) {
        out.push({ step: `GET ${path}`, status: res.status, note: label });
        moduleShapes.push({ path, propKey, label, status: res.status, rows: 0, sampleKeys: [], sample: null });
        continue;
      }
      const props = extractInertiaProps(await res.text());
      const bucket = props?.[propKey] as { data?: Array<Record<string, unknown>> } | undefined;
      const rows = Array.isArray(bucket?.data) ? bucket!.data : [];
      const propKeys = props ? Object.keys(props) : [];
      out.push({ step: `GET ${path}`, status: 200, note: `${label} — props=${propKeys.slice(0, 8).join(",")} rows=${rows.length}` });
      moduleShapes.push({
        path, propKey, label, status: 200, rows: rows.length,
        sampleKeys: rows.length > 0 ? Object.keys(rows[0]) : propKeys,
        sample: rows.length > 0 ? rows[0] : null,
      });
    } catch (e) {
      out.push({ step: `GET ${path}`, status: 0, note: `${label} — ERR ${String(e).slice(0, 60)}` });
      moduleShapes.push({ path, propKey, label, status: 0, rows: 0, sampleKeys: [], sample: null });
    }
  }
  console.log(JSON.stringify(out, null, 2));
  const { writeFileSync } = await import("node:fs");
  writeFileSync(
    "/home/z/my-project/scripts/dir-mkt-expand-002/step3-mkt-probe.json",
    JSON.stringify(moduleShapes, (k, v) => (k === "sample" && v ? { ...v, owner_phone: v.owner_phone ? "۰۹…(موجود)" : null, phone: v.phone ? "۰۹…(موجود)" : null, contactMobile: v.contactMobile ? "۰۹…(موجود)" : null } : v), 2),
    "utf8",
  );
  console.log("\nmodule shapes saved → scripts/dir-mkt-expand-002/step3-mkt-probe.json");
}

main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
