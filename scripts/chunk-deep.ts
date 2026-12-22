/** استخراج کامل اندپوینت‌های account/ از چانک‌های user-panel */
const base = "https://kalanshahr.com";
for (const chunk of ["/_next/static/chunks/896-c6d35a7ea7e55c98.js", "/_next/static/chunks/425-3da9f4382385ebcc.js", "/_next/static/chunks/182-8d098c4e74b4f644.js"]) {
  const code = await (await fetch(base + chunk, { cache: "no-store" })).text();
  console.log(`\n===== ${chunk.slice(-20)} (len ${code.length}) =====`);
  // full account endpoint paths (template or literal)
  for (const m of code.matchAll(/["'`](\/api\/v1\/public\/account\/[a-zA-Z/_${}.-]+)["'`]/g)) console.log(`  ACC ${m[1]}`);
  for (const m of code.matchAll(/account\/([a-zA-Z/_$}{.-]+)/g)) console.log(`  accfrag ${m[1]}`);
  // token attach style
  for (const m of code.matchAll(/[Xx]-[Ss]ite-[Tt]oken["'\s:,]{0,6}[^,;]{0,60}/g)) console.log(`  HDR ${m[0].slice(0, 80)}`);
  // login/OTP endpoints
  for (const m of code.matchAll(/["'`](\/api\/v1\/[a-zA-Z/_-]*(login|otp|OTP|verify|request|token)[a-zA-Z/_-]*)["'`]/g)) console.log(`  AUTH ${m[1]}`);
  for (const m of code.matchAll(/sendOTP\(?[^)]{0,80}/g)) console.log(`  sendOTP ${m[0].slice(0, 90)}`);
}
process.exit(0);
