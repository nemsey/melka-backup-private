/** تحلیل فرم ورود azarmelk.com — فیلدها و اندپوینت لاگین/OTP */
const base = "https://azarmelk.com";
const html = await (await fetch(base + "/auth/login", { cache: "no-store" })).text();
const srcs = [...html.matchAll(/src="(\/[^"]+\.js)"/g)].map((m) => m[1]);
console.log(`login scripts: ${srcs.length}`);
let found: string[] = [];
for (const src of srcs.slice(0, 25)) {
  try {
    const code = await (await fetch(base + src, { cache: "no-store" })).text();
    // فیلدهای فرم و مسیرهای لاگین
    for (const m of code.matchAll(/["'`](\/api\/v1\/[a-zA-Z/_${}.-]*(?:login|otp|OTP|auth|verify|token|password)[a-zA-Z/_${}.-]*)["'`]/gi)) found.push(`${src.slice(-16)}: ENDPOINT ${m[1]}`);
    for (const m of code.matchAll(/iam\/auth\/[a-zA-Z-]+/g)) found.push(`${src.slice(-16)}: IAM ${m[0]}`);
    for (const m of code.matchAll(/(phoneNumber|mobile|otp|code|password)["']?\s*[:,}]/gi)) found.push(`${src.slice(-16)}: FIELD ${m[1]}`);
    for (const m of code.matchAll(/localStorage\.[gs]etItem\(["'][^"']+["']/g)) found.push(`${src.slice(-16)}: ${m[0]}`);
    for (const m of code.matchAll(/authorization["'\s:,{0,8}[^,;]{0,60}/g)) found.push(`${src.slice(-16)}: AUTHHDR ${m[0].slice(0, 70)}`);
  } catch {}
}
console.log([...new Set(found)].slice(0, 50).join("\n"));
process.exit(0);
