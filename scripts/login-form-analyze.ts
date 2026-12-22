/** استخراج کد فرم ورود پنل — فیلدهای بدنهٔ لاگین و مسیر OTP */
const base = process.argv[2] ?? "https://panel.kalanshahr.com";
const chunk = process.argv[3] ?? "/_next/static/chunks/61a2ad644e4ad6bd.js";
const code = await (await fetch(base + chunk, { cache: "no-store" })).text();
console.log(`chunk len=${code.length}\n`);
for (const pat of [/login\s*[:=]\s*["'][^"']+["']/g, /phoneNumber/g, /otp|OTP/g, /password/g, /sendOTP/g, /apiService|api\./g, /verify/g]) {
  let n = 0;
  for (const m of code.matchAll(pat)) {
    if (n++ >= 4) break;
    const s = Math.max(0, m.index - 150);
    console.log(`--- ${pat.source} @${m.index} ---`);
    console.log(code.slice(s, m.index + 180).replace(/\s+/g, " ") + "\n");
  }
}
process.exit(0);
