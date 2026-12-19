/** تحلیل باندل سایت azarmelk.com — اندپوینت‌های احراز و account (v1) */
const base = "https://azarmelk.com";
for (const p of ["/", "/user-panel", "/login", "/auth/login", "/panel", "/admin"]) {
  try {
    const res = await fetch(base + p, { redirect: "manual", cache: "no-store" });
    console.log(`${p} → ${res.status} ${res.headers.get("location") ?? ""}`);
  } catch { console.log(`${p} → ERROR`); }
}
const html = await (await fetch(base + "/", { cache: "no-store" })).text();
const srcs = [...html.matchAll(/src="(\/[^"]+\.js)"/g)].map((m) => m[1]);
console.log(`\nhome scripts: ${srcs.length}`);
let found: string[] = [];
for (const src of srcs.slice(0, 20)) {
  try {
    const code = await (await fetch(base + src, { cache: "no-store" })).text();
    for (const m of code.matchAll(/["'`](\/api\/v1\/[a-zA-Z/_${}.-]+)["'`]/g)) found.push(m[1]);
    for (const m of code.matchAll(/https?:\/\/api\.[a-z]+\.[a-z]+/g)) found.push(`BASE ${m[0]}`);
    for (const m of code.matchAll(/authorization["'\s:]{0,6}[^,;]{0,50}/g)) found.push(`AUTHHDR ${m[0].slice(0, 60)}`);
    for (const m of code.matchAll(/[Xx]-[Ss]ite-[Tt]oken["'\s:]{0,6}[^,;]{0,40}/g)) found.push(`XST ${m[0].slice(0, 50)}`);
    for (const m of code.matchAll(/localStorage\.[gs]etItem\(["'][^"']+["']\)/g)) found.push(`LS ${m[0]}`);
  } catch {}
}
console.log([...new Set(found)].slice(0, 60).join("\n"));
process.exit(0);
