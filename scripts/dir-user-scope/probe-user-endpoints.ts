/**
 * DIR-USER-SCOPE-EXTRACTION · فاز ۱/۲ — پروب سریع اندپوینت‌های سطح کاربر (USER)
 * با توکن خزانه (بدون چاپ هیچ توکنی — فقط وضعیت HTTP و شکل پاسخ).
 * استفاده: bun scripts/dir-user-scope/probe-user-endpoints.ts [deptKey]
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";
import { getJahatDepartment, JAHAT_DEPARTMENT_KEYS } from "../../src/lib/integrations/jahat/departments";

const CANDIDATES_V2 = [
  "/api/v1/user/profile",
  "/api/v1/user/me",
  "/api/v1/user/info",
  "/api/v1/account/profile",
  "/api/v1/account/me",
  "/api/v1/user/owner/getList?page=1&limit=10",
  "/api/v1/user/favorite/list?page=1",
  "/api/v1/user/estate/getList?page=1",
  "/api/v1/account/estate/list?page=1",
  "/api/v1/user/request/getList?page=1",
];

const CANDIDATES_V1 = [
  "/api/v1/client/iam/user/profile",
  "/api/v1/client/iam/user/me",
  "/api/v1/client/dashboard/estate/getRequestList?page=1&limit=10",
  "/api/v1/client/estate/getList?page=1&limit=10",
];

async function probeOne(base: string, path: string, token: string, origin: string): Promise<{ path: string; status: number; bodyShape: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(`${base}${path}`, {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: "application/json", Authorization: `Bearer ${token}`, "X-Site-Token": token },
    });
    const text = await res.text();
    let shape = "empty";
    if (text) {
      try {
        const j = JSON.parse(text) as Record<string, unknown>;
        shape = `json{${Object.keys(j).slice(0, 8).join(",")}} len=${text.length}`;
      } catch {
        shape = `text len=${text.length} head=${text.slice(0, 80)}`;
      }
    }
    return { path, status: res.status, bodyShape: shape };
  } catch (err) {
    return { path, status: 0, bodyShape: `ERR ${err instanceof Error ? err.message : "network"}` };
  } finally {
    clearTimeout(timer);
  }
}

const deptArg = process.argv[2] as (typeof JAHAT_DEPARTMENT_KEYS)[number] | undefined;
const depts = deptArg ? [deptArg] : JAHAT_DEPARTMENT_KEYS;

for (const key of depts) {
  const dept = getJahatDepartment(key)!;
  const s = await readMotherSession(null, key).catch(() => null);
  console.log(`\n===== ${key} (${dept.apiBase}) =====`);
  if (!s?.token) {
    console.log("  (no vault token)");
    continue;
  }
  // خاستگاه پلتفرم: کوکی‌ها روی دامنهٔ غیر-دپارتمان → پروب روی همان خاستگاه
  const cookieHost = s.cookies.find((c) => c.name === "accessToken")?.domain ?? null;
  const deptHost = new URL(dept.apiBase).hostname;
  const platformHosts = new Set([new URL(dept.website).hostname, dept.panelWebsite ? new URL(dept.panelWebsite).hostname : ""].filter(Boolean));
  const base = cookieHost && !platformHosts.has(cookieHost) && cookieHost !== deptHost
    ? `https://${cookieHost}`
    : dept.apiBase;
  console.log(`  probe-base: ${base}${base !== dept.apiBase ? " (خاستگاه پلتفرم)" : ""}`);
  const candidates = dept.dialect === "v1-client" ? CANDIDATES_V1 : CANDIDATES_V2;
  for (const p of candidates) {
    const r = await probeOne(base, p, s.token, key);
    console.log(`  ${String(r.status).padStart(3)}  ${r.path}  → ${r.bodyShape.slice(0, 120)}`);
  }
}
process.exit(0);
