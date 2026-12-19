const base = "https://azarmelk.com";
const html = await (await fetch(base + "/auth/login", { cache: "no-store" })).text();
const srcs = [...html.matchAll(/src="(\/[^"]+\.js)"/g)].map((m) => m[1]);
console.log("chunks:", JSON.stringify(srcs.slice(0, 20), null, 0));
let saved = 0;
for (const src of srcs) {
  try {
    const code = await (await fetch(base + src, { cache: "no-store" })).text();
    if (code.includes("sendOTP") || code.includes("iam/auth/login")) {
      console.log(`\n===== ${src} (len ${code.length}) — has login flow =====`);
      // محل فراخوانی sendOTP و login
      for (const m of code.matchAll(/sendOTP|iam\/auth\/login|auth\/login/g)) {
        const s = Math.max(0, m.index - 300);
        console.log(`--- @${m.index} ---`);
        console.log(code.slice(s, m.index + 320).replace(/\s+/g, " ") + "\n");
      }
      if (++saved >= 3) break;
    }
  } catch {}
}
process.exit(0);
