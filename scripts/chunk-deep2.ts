const base = "https://kalanshahr.com";
for (const chunk of ["/_next/static/chunks/896-c6d35a7ea7e55c98.js", "/_next/static/chunks/425-3da9f4382385ebcc.js"]) {
  const code = await (await fetch(base + chunk, { cache: "no-store" })).text();
  console.log(`\n===== ${chunk.slice(-20)} =====`);
  for (const m of code.matchAll(/account/g)) {
    const s = Math.max(0, m.index - 120);
    console.log("  ..." + code.slice(s, m.index + 140).replace(/\s+/g, " ") + "...");
  }
}
process.exit(0);
