#!/usr/bin/env bun
/**
 * probe-site-routes.ts — DIR-MKT-GOLDEN100-20261226 · پروب ۷ (مسیرهای تازهٔ سایت عمومی)
 * ---------------------------------------------------------------------------
 * کشف از ziggy صفحهٔ آگهی عمومی (melketun.com):
 *   ۱) getPropertyRequests/{page} — فهرست عمومی درخواست‌های سایت (نام/موبایل متقاضی؟)
 *   ۲) درخواست-آگهی/{id}-{slug} — صفحهٔ جزئیات عمومی هر درخواست!
 *   ۳) public/profile/{id} — پروفایل عمومی کاربران سایت
 *   ۴) api/property/GetFromVTiger + GetPropertyRequestFromVTiger (POST) — پل CRM
 *   ۵) getProperties/{page} — فهرست عمومی املاک (ساختار کامل ردیف)
 */
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const OUT: string[] = [];
const log = (s = "") => { console.log(s); OUT.push(s); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  const { writeFileSync } = await import("node:fs");
  const UA = { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36" };
  const get = async (path: string) => {
    const r = await mktFetch(`https://melketun.com${path}`, { headers: UA, redirect: "manual", timeoutMs: 40000 });
    return { status: r.status, text: r.text, via: r.via };
  };
  const save = (name: string, text: string) => writeFileSync(`/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/${name}`, text, "utf8");

  // ═══ ۱) getPropertyRequests ═══
  log("\n══ ۱) getPropertyRequests — فهرست درخواست‌های عمومی سایت ══");
  {
    const r = await get("/getPropertyRequests");
    log(`  page 1 → HTTP ${r.status} · len=${r.text.length}`);
    save("site-getPropertyRequests-p1.html", r.text);
    const m = r.text.match(/<div[^>]*id="app"[^>]*data-page="([^"]*)"/);
    if (m) {
      const page = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&"));
      const props = page.props as Record<string, unknown>;
      const keys = Object.keys(props).filter((k) => !["errors", "name", "quote", "auth", "ziggy", "sidebarOpen", "pageLocation", "headTags", "bottom_tag"].includes(k));
      log(`  کلیدهای داده: ${keys.join(", ")}`);
      for (const k of keys) {
        const v = props[k];
        if (Array.isArray(v)) { log(`  ${k}: آرایه ${v.length} · نمونه: ${JSON.stringify(v[0]).slice(0, 500)}`); }
        else if (v && typeof v === "object") {
          const d = v as { data?: Array<Record<string, unknown>> };
          if (Array.isArray(d.data)) log(`  ${k}: ${d.data.length} ردیف · نمونه: ${JSON.stringify(d.data[0]).slice(0, 600)}`);
          else log(`  ${k}: ${JSON.stringify(v).slice(0, 400)}`);
        }
      }
    }
    await sleep(2500);
    for (const p of [2, 5, 20]) {
      const r2 = await get(`/getPropertyRequests/${p}`);
      const m2 = r2.text.match(/<div[^>]*id="app"[^>]*data-page="([^"]*)"/);
      let n = -1;
      if (m2) {
        try {
          const pg = JSON.parse(m2[1].replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&"));
          for (const v of Object.values(pg.props as Record<string, unknown>)) {
            const d = v as { data?: unknown[] };
            if (d && Array.isArray(d.data)) { n = d.data.length; break; }
            if (Array.isArray(v)) { n = (v as unknown[]).length; break; }
          }
        } catch { n = -1; }
      }
      log(`  page ${p} → HTTP ${r2.status} · ردیف ${n}`);
      await sleep(2500);
    }
  }

  // ═══ ۲) درخواست-آگهی — صفحهٔ جزئیات درخواست ═══
  log("\n══ ۲) درخواست-آگهی/{id}-{slug} — جزئیات عمومی درخواست ══");
  {
    const r = await get("/getPropertyRequests");
    const m = r.text.match(/<div[^>]*id="app"[^>]*data-page="([^"]*)"/);
    let firstUrl = "";
    if (m) {
      try {
        const pg = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&"));
        for (const v of Object.values(pg.props as Record<string, unknown>)) {
          const d = v as { data?: Array<Record<string, unknown>> };
          if (d && Array.isArray(d.data) && d.data.length > 0) {
            const row = d.data[0];
            log(`  ردیف نمونهٔ درخواست: ${JSON.stringify(row).slice(0, 500)}`);
            const id = row.id ?? row.requestId ?? row.full_id;
            const slug = (row.slug as string | undefined) ?? "x";
            if (id != null) firstUrl = `/درخواست-آگهی/${id}-${slug}`;
            break;
          }
        }
      } catch { /* ignore */ }
    }
    if (firstUrl) {
      const r2 = await get(encodeURI(firstUrl));
      log(`  GET ${firstUrl} → HTTP ${r2.status} · len=${r2.text.length}`);
      save("site-request-detail.html", r2.text);
      // جستجوی موبایل/نام در متن
      const mobs = [...r2.text.matchAll(/09\d{9}/g)].map((x) => x[0]);
      log(`  موبایل‌های در صفحه: ${[...new Set(mobs)].slice(0, 5).join(", ")}`);
    } else log("  نشانی درخواستی نیافتیم");
    await sleep(2500);
  }

  // ═══ ۳) public/profile/{id} ═══
  log("\n══ ۳) public/profile/{id} — پروفایل عمومی ══");
  for (const id of ["512", "2995", "444"]) {
    const r = await get(`/public/profile/${id}`);
    log(`  profile/${id} → HTTP ${r.status} · len=${r.text.length}`);
    if (r.status === 200) {
      const mobs = [...new Set([...r.text.matchAll(/09\d{9}/g)].map((x) => x[0]))];
      const title = r.text.match(/<title>([^<]*)</)?.[1];
      log(`    title: ${title ?? "?"} · موبایل‌ها: ${mobs.slice(0, 4).join(", ")}`);
      if (id === "512") save("site-profile-512.html", r.text);
    }
    await sleep(2500);
  }

  // ═══ ۴) api/property/GetFromVTiger (POST) ═══
  log("\n══ ۴) api/property/GetFromVTiger — پل CRM ══");
  {
    const r = await mktFetch("https://melketun.com/api/property/GetFromVTiger", {
      method: "POST",
      headers: { ...UA, "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
      body: "{}",
      redirect: "manual",
      timeoutMs: 40000,
    });
    log(`  POST → HTTP ${r.status} · len=${r.text.length} · ${r.text.slice(0, 400).replace(/\s+/g, " ")}`);
    await sleep(2500);
    const r2 = await mktFetch("https://melketun.com/api/property/GetPropertyRequestFromVTiger", {
      method: "POST",
      headers: { ...UA, "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
      body: "{}",
      redirect: "manual",
      timeoutMs: 40000,
    });
    log(`  POST requests → HTTP ${r2.status} · len=${r2.text.length} · ${r2.text.slice(0, 400).replace(/\s+/g, " ")}`);
    await sleep(2500);
  }

  // ═══ ۵) getProperties — ساختار کامل ═══
  log("\n══ ۵) getProperties/{page} — ساختار کامل ردیف عمومی ══");
  {
    const r = await get("/getProperties");
    const m = r.text.match(/<div[^>]*id="app"[^>]*data-page="([^"]*)"/);
    log(`  page 1 → HTTP ${r.status}`);
    if (m) {
      try {
        const pg = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&"));
        for (const [k, v] of Object.entries(pg.props as Record<string, unknown>)) {
          if (["errors", "name", "quote", "auth", "ziggy", "sidebarOpen", "headTags"].includes(k)) continue;
          const d = v as { data?: Array<Record<string, unknown>> };
          if (d && Array.isArray(d.data) && d.data.length > 0) {
            log(`  ${k}: ${d.data.length} ردیف · کلیدها: ${Object.keys(d.data[0]).join(",")}`);
            log(`  نمونه: ${JSON.stringify(d.data[0]).slice(0, 600)}`);
          }
        }
      } catch (e) { log(`  parse: ${e}`); }
    }
  }

  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-site-routes.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-site-routes.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
