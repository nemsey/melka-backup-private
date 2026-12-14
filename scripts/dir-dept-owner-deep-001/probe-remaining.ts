/**
 * DIR-DEPT-OWNER-DEEP-001 — پروب ۸: منابع باقی‌مانده
 * A) AZM advisorContactLogs (عمومی 200) — داده کامل
 * B) AZM properties فیلد در چند آگهی (شاید جایی پُر باشد)
 * C) صفحهٔ آگهی سایت KSH (SSR) — نمایش تماس مالک؟
 * D) jahatcrm.ir — پلتفرم مادر
 */
const AZM = "https://api.azarmelk.com";

async function jget(url: string, timeoutMs = 20000): Promise<{ status: number; body: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store", headers: { Accept: "application/json" } });
    return { status: res.status, body: (await res.text()).slice(0, 3000) };
  } catch (e) {
    return { status: -1, body: String(e).slice(0, 200) };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  console.log("═══ A) AZM advisorContactLogs (عمومی) ═══");
  const logs = await jget(`${AZM}/api/v1/client/estate/advisorContactLogs?page=1&limit=5`);
  console.log(`[${logs.status}] ${logs.body.slice(0, 900)}`);

  console.log("\n═══ B) AZM — فیلد properties در ۱۵ آگهی نخست ═══");
  const list = await jget(`${AZM}/api/v1/client/estate/getList?page=1&limit=15`, 30000);
  try {
    const parsed = JSON.parse(list.body) as { data?: Array<{ id: string; estateCode: number }> };
    const items = parsed.data ?? [];
    let withProps = 0;
    for (const it of items) {
      const d = await jget(`${AZM}/api/v1/client/estate/get?id=${it.id}`);
      try {
        const det = JSON.parse(d.body) as { data?: { properties?: unknown; adviser?: unknown } };
        const props = det.data?.properties;
        const hasProps = props !== null && props !== undefined && Object.keys(props as object).length > 0;
        if (hasProps) {
          withProps += 1;
          console.log(`  · AZM-${it.estateCode}: properties = ${JSON.stringify(props).slice(0, 200)}`);
        }
      } catch {
        /* رد */
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    console.log(`  ← ${withProps} از ${items.length} آگهی properties پُر داشت`);
  } catch {
    console.log("  خطای تجزیهٔ getList");
  }

  console.log("\n═══ C) صفحهٔ SSR آگهی KSH — جست‌وجوی «مالک/تماس» ═══");
  const search = await jget("https://api.kalanshahr.com/api/v1/public/estate/search?page=1&limit=1");
  try {
    const uuid = (JSON.parse(search.body) as { data: Array<{ id: string }> }).data[0].id;
    const page = await jget(`https://kalanshahr.com/listings/${uuid}`);
    const html = page.body;
    // جست‌وجوی شماره موبایل و برچسب مالک در HTML
    const mobiles = new Set<string>();
    for (const m of html.matchAll(/09\d{9}/g)) mobiles.add(m[0]);
    console.log(`  صفحه: ${page.status} · ${html.length} bytes · موبایل‌های یافت‌شده: ${[...mobiles].slice(0, 10).join(", ") || "هیچ"}`);
    for (const m of html.matchAll(/.{60}مالک.{60}/g)) {
      console.log(`  🔎 «مالک»: …${m[0].replace(/\s+/g, " ").slice(0, 120)}…`);
    }
    for (const m of html.matchAll(/.{60}تماس.{60}/g)) {
      console.log(`  🔎 «تماس»: …${m[0].replace(/\s+/g, " ").slice(0, 120)}…`);
    }
  } catch {
    console.log("  خطا");
  }

  console.log("\n═══ D) jahatcrm.ir — پلتفرم مادر ═══");
  const jc = await jget("https://jahatcrm.ir");
  console.log(`[${jc.status}] ${jc.body.length} bytes · اول ۲۰۰ کاراکتر: ${jc.body.slice(0, 200).replace(/\s+/g, " ")}`);
  const app = await jget("https://app.jahatcrm.ir");
  console.log(`[app.jahatcrm.ir ${app.status}] ${app.body.slice(0, 250).replace(/\s+/g, " ")}`);
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
