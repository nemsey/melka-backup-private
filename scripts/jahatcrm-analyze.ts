const base = "https://app.jahatcrm.ir";
for (const path of ["/auth/login", "/", "/dashboard", "/login"]) {
  try {
    const res = await fetch(base + path, { redirect: "manual", cache: "no-store" });
    console.log(`${path} → ${res.status} ${res.headers.get("location") ?? ""}`);
  } catch (e) { console.log(`${path} → NET ERROR ${String(e).slice(0, 70)}`); }
}
let html = "";
try { html = await (await fetch(base + "/auth/login", { cache: "no-store" })).text(); } catch {}
const srcs = [...html.matchAll(/src="(\/[^"]+\.js)"/g)].map((m) => m[1]);
console.log(`login scripts: ${srcs.length}`);
let found: string[] = [];
for (const src of srcs.slice(0, 30)) {
  try {
    const code = await (await fetch(base + src, { cache: "no-store" })).text();
    for (const m of code.matchAll(/["'`](\/api\/v1\/[a-zA-Z/_${}.-]+)["'`]/g)) found.push(m[1]);
    for (const m of code.matchAll(/refresh[-_]?[Tt]oken[^"'`\s]{0,40}/g)) found.push(`REFRESH ${m[0].slice(0, 60)}`);
    for (const m of code.matchAll(/iam\/auth\/[a-zA-Z-]+/g)) found.push(`IAM ${m[0]}`);
  } catch {}
}
console.log([...new Set(found)].slice(0, 80).join("\n"));
process.exit(0);
