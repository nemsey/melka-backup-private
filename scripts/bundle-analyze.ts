/**
 * تحلیل باندل JS پنل — یافتن نحوهٔ احراز و اندپوینت‌های API واقعی
 */
const panelBase = process.argv[2] ?? "https://panel.kalanshahr.com";
const html = await (await fetch(`${panelBase}/auth/login`, { cache: "no-store" })).text();
const srcs = [...html.matchAll(/src="(\/[^"]+\.js)"/g)].map((m) => m[1]);
console.log(`login page scripts: ${srcs.length}`);
const allCode = srcs.map((s) => s).join("\n");

let found: string[] = [];
for (const src of srcs) {
  try {
    const code = await (await fetch(`${panelBase}${src}`, { cache: "no-store" })).text();
    // find auth headers
    for (const re of [/Authorization["'\s:]+[^"'`\s]{0,30}/g, /[Xx]-[Ss]ite-[Tt]oken["'\s:]+[^"'`\s]{0,30}/g, /Bearer\s*\$\{[^}]+\}/g, /accessToken/g, /refresh[-_]?[Tt]oken/g]) {
      for (const m of code.matchAll(re)) found.push(`${src}: ${m[0]}`);
    }
    // find api base + endpoints
    for (const m of code.matchAll(/https?:\/\/api\.[a-z]+\.[a-z]+/g)) found.push(`${src}: BASE ${m[0]}`);
    for (const m of code.matchAll(/["'`](\/api\/v1\/[a-zA-Z/_${}.-]+)["'`]/g)) found.push(`${src}: PATH ${m[1]}`);
    for (const m of code.matchAll(/["'`](api\/v1\/[a-zA-Z/_${}.-]+)["'`]/g)) found.push(`${src}: PATH ${m[1]}`);
    // login endpoint
    for (const m of code.matchAll(/["'`]([^"'`]*login[^"'`]*)["'`]/g)) {
      const s = m[1];
      if (s.includes("/") && s.length < 80 && !s.includes("_next")) found.push(`${src}: LOGIN? ${s}`);
    }
  } catch (e) { console.log(`fetch ${src} failed: ${String(e).slice(0, 60)}`); }
}
const uniq = [...new Set(found)];
console.log(uniq.slice(0, 80).join("\n"));
console.log(`\ntotal unique findings: ${uniq.length}`);
process.exit(0);
