/** استخراج بافت دقیق استفاده از توکن در باندل پنل (KSH) */
const panelBase = process.argv[2] ?? "https://panel.kalanshahr.com";
const chunk = process.argv[3] ?? "/_next/static/chunks/2861994a04e75abd.js";
const code = await (await fetch(`${panelBase}${chunk}`, { cache: "no-store" })).text();
console.log(`chunk len=${code.length}`);

function ctx(pattern: RegExp, span = 260, max = 6) {
  let n = 0;
  const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g");
  for (const m of code.matchAll(re)) {
    if (n++ >= max) break;
    const s = Math.max(0, m.index - span);
    const snippet = code.slice(s, m.index + span).replace(/\s+/g, " ");
    console.log(`\n--- ${pattern} @${m.index} ---\n${snippet}`);
  }
}

ctx(/requestNewAccessTokenWithRefreshToken/, 320, 4);
ctx(/Bearer \$\{t\}/, 200, 3);
ctx(/"accessToken"|'accessToken'/, 180, 8);
ctx(/document\.cookie/, 200, 5);
ctx(/withCredentials/, 150, 3);
ctx(/X-Site-Token|x-site-token/, 150, 4);
ctx(/owner\/getList/, 250, 3);
ctx(/clientEstateRequest\/getList/, 250, 3);
process.exit(0);
