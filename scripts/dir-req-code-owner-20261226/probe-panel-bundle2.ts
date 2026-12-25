#!/usr/bin/env bun
/** جست‌وجوی شکل ردیف مالک در باندل — فیلدهای رندرشدهٔ صفحهٔ مالکان پنل v2 */
const base = "https://panel.kalanshahr.com";
const html = await (await fetch(base + "/dashboard", { cache: "no-store" })).text();
const srcs = [...html.matchAll(/src="(\/_next\/static\/chunks\/[^"]+\.js)"/g)].map((m) => m[1]);
const hits: string[] = [];
for (const src of srcs) {
  try {
    const code = await (await fetch(base + src, { cache: "no-store" })).text();
    // getOwnerList call sites with data handling
    for (const m of code.matchAll(/.{100}getOwnerList.{500}/g)) hits.push({ src, ctx: m[0].replace(/\s+/g, " ") } as never as string);
    // type definitions of owner rows
    for (const m of code.matchAll(/.{80}(ownerEstate|ownerList|OwnerList).{400}/g)) hits.push(`[TYPE ${src}] ` + m[0].replace(/\s+/g, " "));
  } catch {}
}
console.log("hits:", hits.length);
const seen = new Set<string>();
for (const h of hits.map((x) => (typeof x === "string" ? x : JSON.stringify(x)))) {
  if (seen.has(h.slice(0, 90))) continue;
  seen.add(h.slice(0, 90));
  console.log("---\n" + h.slice(0, 640) + "\n");
}
