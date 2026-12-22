/**
 * DIR-MKT-EXPAND-002 · گام دوم — جاروی نهایی فراژرف M2 کلانشهر/رویال‌ملک:
 * همهٔ مسیرهای باقی‌مانده عین قانون ۱۶ (خسته‌کردن تمام مسیرها پیش از هر حکم):
 *   ۱) customerSummary با userId خود کاربر (سنجش دامنهٔ کاربری)
 *   ۲) clientEstateRequest/get با requestId آزمایشی
 *   ۳) crm/matches/forRequest
 *   ۴) صفحات عمومی سایت (خریداران/فروشندگان/درخواست) از HTML عمومی
 *   ۵) public/account/requests با x-site-token کاندید (کوکی سشن)
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

const OUT = "scripts/dir-mkt-expand-002/step2-final-m2-sweep.json";
const KSH_USER_ID = "0c006c53-5321-4a9f-9b1a-ba2d8c12446d";
const RLM_USER_ID = "d6d14907-41c6-40c4-937b-cee9a24ece00";

interface Res { label: string; status: number; bodyHead: string }

async function call(base: string, path: string, token: string, extraHeaders: Record<string, string> = {}): Promise<Res> {
  try {
    const r = await fetch(`${base}${path}`, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}`, ...extraHeaders },
      cache: "no-store", signal: AbortSignal.timeout(18_000),
    });
    return { label: `${base.replace("https://", "")}${path.slice(0, 70)}`, status: r.status, bodyHead: (await r.text().catch(() => "")).slice(0, 350) };
  } catch (e) {
    return { label: `${base.replace("https://api", "")}${path.slice(0, 70)}`, status: -1, bodyHead: `NET ${String(e).slice(0, 80)}` };
  }
}

async function sweep(key: "kalanshahr" | "royalmelk", base: string, userId: string, results: Res[]): Promise<void> {
  const session = await readMotherSession(null, key).catch(() => null);
  if (!session?.token) { results.push({ label: `${key}: no token`, status: -2, bodyHead: "" }); return; }
  const t = session.token;
  const qs = `?page=1&limit=10`;
  results.push(await call(base, `/api/v1/clientEstateRequest/customerSummary?userId=${userId}${qs}`, t));
  results.push(await call(base, `/api/v1/clientEstateRequest/get?requestId=00000000-0000-0000-0000-000000000000${qs}`, t));
  results.push(await call(base, `/api/v1/crm/matches/forRequest?requestId=00000000-0000-0000-0000-000000000000${qs}`, t));
  results.push(await call(base, `/api/v1/clientEstateRequest/getList?userId=${userId}${qs}`, t));
  results.push(await call(base, `/api/v1/clientEstateRequest/getList?advisorId=${userId}${qs}`, t));
  results.push(await call(base, `/api/v1/public/account/requests${qs}`, t, { "X-Site-Token": t }));
  results.push(await call(base, `/api/v1/crm/dealCandidates/requests?estateId=${userId}${qs}`, t));
  // صفحات عمومی سایت — درخواست‌محور؟
  for (const p of ["/requests", "/buy-requests", "/درخواست‌ها"]) {
    try {
      const r = await fetch(`https://${key === "kalanshahr" ? "kalanshahr" : "royalmelk"}.com${p}`, { redirect: "manual", signal: AbortSignal.timeout(15_000) });
      results.push({ label: `public-site ${p}`, status: r.status, bodyHead: `redirect→${r.headers.get("location") ?? "-"}` });
    } catch { results.push({ label: `public-site ${p}`, status: -1, bodyHead: "NET" }); }
  }
}

async function main(): Promise<void> {
  const results: Res[] = [];
  console.log("═══ کلانشهر ═══");
  await sweep("kalanshahr", "https://api.kalanshahr.com", KSH_USER_ID, results);
  console.log("═══ رویال‌ملک ═══");
  await sweep("royalmelk", "https://api.royalmelk.com", RLM_USER_ID, results);
  for (const r of results) console.log(`${r.status >= 0 ? r.status : "ERR"} ${r.label} → ${r.bodyHead.slice(0, 120).replace(/\n/g, " ")}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), results }, null, 2), "utf8");
  console.log("saved →", OUT);
}
main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
