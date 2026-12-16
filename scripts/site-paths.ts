const base = process.argv[2] ?? "https://kalanshahr.com";
for (const p of ["/", "/login", "/auth/login", "/user-panel", "/user-panel/requests", "/account", "/panel"]) {
  try {
    const res = await fetch(base + p, { redirect: "manual", cache: "no-store" });
    const loc = res.headers.get("location") ?? "";
    console.log(`${p} → ${res.status} ${loc ? "→ " + loc : ""}`);
  } catch (e) { console.log(`${p} → ERROR`); }
}
process.exit(0);
