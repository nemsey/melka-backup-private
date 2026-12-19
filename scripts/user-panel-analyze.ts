/** تحلیل JS صفحهٔ user-panel سایت عمومی — اندپوینت‌های account و سبک احراز */
const base = process.argv[2] ?? "https://kalanshahr.com";
const page = process.argv[3] ?? "/user-panel";
const html = await (await fetch(base + page, { cache: "no-store" })).text();
const srcs = [...html.matchAll(/src="(\/[^"]+\.js)"/g)].map((m) => m[1]);
console.log(`scripts on ${page}: ${srcs.length}`);
let found: string[] = [];
for (const src of srcs) {
  try {
    const code = await (await fetch(base + src, { cache: "no-store" })).text();
    for (const m of code.matchAll(/["'`](\/api\/v1\/[a-zA-Z/_${}.-]+)["'`]/g)) found.push(`${src.slice(-24)}: ${m[1]}`);
    for (const m of code.matchAll(/[Xx]-[Ss]ite-[Tt]oken/g)) found.push(`${src.slice(-24)}: X-Site-Token!`);
    for (const m of code.matchAll(/Authorization/g)) found.push(`${src.slice(-24)}: Authorization`);
    for (const m of code.matchAll(/["'`]accessToken["'`]/g)) found.push(`${src.slice(-24)}: accessToken`);
    for (const m of code.matchAll(/https?:\/\/api\.[a-z]+\.[a-z]+/g)) found.push(`${src.slice(-24)}: BASE ${m[0]}`);
    for (const m of code.matchAll(/sendOTP|verifyOTP|otp/gi)) found.push(`${src.slice(-24)}: OTP ${m[0]}`);
    for (const m of code.matchAll(/["'`](\/api\/v1\/public\/[a-zA-Z/_-]+)["'`]/g)) found.push(`${src.slice(-24)}: PUB ${m[1]}`);
  } catch {}
}
console.log([...new Set(found)].slice(0, 60).join("\n"));
process.exit(0);
