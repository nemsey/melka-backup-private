const base = "https://azarmelk.com";
for (const chunk of ["/_next/static/chunks/2ea42e32b76bc.js", "/_next/static/chunks/393690edd595b.js", "/_next/static/chunks/06e8297f527a5.js"]) {
  const code = await (await fetch(base + chunk, { cache: "no-store" })).text();
  console.log(`\n===== ${chunk.slice(-14)} (len ${code.length}) =====`);
  for (const pat of [/sendOTP/g, /auth\/login/g, /iam\/auth\/login/g, /login\s*\(/g]) {
    let n = 0;
    for (const m of code.matchAll(pat)) {
      if (n++ >= 2) break;
      const s = Math.max(0, m.index - 260);
      console.log(`--- ${pat.source} @${m.index} ---`);
      console.log(code.slice(s, m.index + 300).replace(/\s+/g, " ") + "\n");
    }
  }
}
process.exit(0);
