const base = "https://azarmelk.com";
const code = await (await fetch(base + "/_next/static/chunks/8149-2a3e45555cd573a2.js", { cache: "no-store" })).text();
for (const pat of [/useSendOtpMutation/g, /useLoginMutation/g, /apiService\.post/g]) {
  let n = 0;
  for (const m of code.matchAll(pat)) {
    if (n++ >= 3) break;
    const s = Math.max(0, m.index - 200);
    console.log(`--- ${pat.source} @${m.index} ---`);
    console.log(code.slice(s, m.index + 420).replace(/\s+/g, " ") + "\n");
  }
}
// فیلدهای پاسخ لاگین
for (const m of code.matchAll(/accessToken/g)) {
  const s = Math.max(0, m.index - 250);
  console.log(`--- accessToken ctx @${m.index} ---`);
  console.log(code.slice(s, m.index + 250).replace(/\s+/g, " ") + "\n");
}
process.exit(0);
