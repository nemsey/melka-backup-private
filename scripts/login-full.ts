const code = await (await fetch("https://panel.kalanshahr.com/_next/static/chunks/61a2ad644e4ad6bd.js", { cache: "no-store" })).text();
// بافت کامل موفقیت لاگین — کوکی‌ها و ریدایرکت
const idx = code.indexOf("setCookie?.(\"token\"");
console.log("=== LOGIN SUCCESS HANDLING (full) ===");
console.log(code.slice(Math.max(0, idx - 700), idx + 900).replace(/\s+/g, " "));
console.log("\n\n=== USE LOGIN MUTATION def ===");
const idx2 = code.indexOf("useLoginMutation");
console.log(code.slice(Math.max(0, idx2 - 100), idx2 + 700).replace(/\s+/g, " "));
process.exit(0);
