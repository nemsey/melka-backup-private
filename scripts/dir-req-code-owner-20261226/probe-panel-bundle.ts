#!/usr/bin/env bun
/** تحلیل باندل JS پنل v2 — شکل پاسخ رجیستری مالک (user/owner/getList) از خود پنل */
const base = "https://panel.kalanshahr.com";
const html = await (await fetch(base + "/dashboard", { cache: "no-store" })).text();
const srcs = [...html.matchAll(/src="(\/_next\/static\/chunks\/[^"]+\.js)"/g)].map((m) => m[1]);
console.log(`chunks: ${srcs.length}`);
let ownerCtx: string[] = [];
let estateCtx: string[] = [];
for (const src of srcs.slice(0, 25)) {
  try {
    const code = await (await fetch(base + src, { cache: "no-store" })).text();
    // user/owner/getList — بافت اطراف
    for (const m of code.matchAll(/.{240}user\/owner\/getList.{420}/g)) {
      ownerCtx.push(m[0].replace(/\s+/g, " "));
    }
    for (const m of code.matchAll(/.{160}estate\/admin\/getList.{320}/g)) {
      estateCtx.push(m[0].replace(/\s+/g, " "));
    }
  } catch {}
}
console.log("\n═══ user/owner/getList contexts:", ownerCtx.length);
for (const c of ownerCtx.slice(0, 5)) console.log("---\n" + c.slice(0, 700) + "\n");
console.log("\n═══ estate/admin/getList contexts:", estateCtx.length);
for (const c of estateCtx.slice(0, 3)) console.log("---\n" + c.slice(0, 500) + "\n");
