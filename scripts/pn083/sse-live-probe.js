// PN-083 — شاهد زندهٔ SSE: کانال /api/events — رویدادهای ready + changes-status + نبض
const fs = require("fs");
const BASE = "http://127.0.0.1:3000";

function masterCode() {
  for (const f of ["/home/z/my-project/.env.local", "/home/z/my-project/.env"]) {
    try {
      for (const line of fs.readFileSync(f, "utf8").split("\n")) {
        if (line.startsWith("MASTER_ACCESS_CODE=")) return line.split("=")[1].trim().replace(/["']/g, "");
      }
    } catch (e) {}
  }
  throw new Error("MASTER_ACCESS_CODE not found");
}

async function main() {
  const login = await fetch(`${BASE}/api/v1/auth/master-login`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ masterCode: masterCode() }),
  });
  const token = (await login.json())?.token;
  if (!token) throw new Error("login failed");

  const LISTEN_MS = 30_000;
  const t0 = Date.now();
  const res = await fetch(`${BASE}/api/events?channels=changes,customer-log&token=${encodeURIComponent(token)}`, {
    headers: { accept: "text/event-stream" },
  });
  const report = {
    status: res.status,
    contentType: res.headers.get("content-type"),
    events: [],
    heartbeats: 0,
    bytesIn: 0,
    listenedMs: LISTEN_MS,
  };
  console.log("HTTP", res.status, "·", report.contentType);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let done = false;
  while (!done && Date.now() - t0 < LISTEN_MS) {
    const { value, done: d } = await Promise.race([
      reader.read(),
      new Promise((r) => setTimeout(() => r({ value: undefined, done: true, timeout: true }), LISTEN_MS)),
    ]);
    if (d) { done = true; break; }
    if (!value) continue;
    report.bytesIn += value.byteLength;
    buffer += decoder.decode(value, { stream: true });
    // تجزیهٔ فریم‌های SSE
    let idx;
    while ((idx = buffer.indexOf("\n\n")) >= 0) {
      const frame = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      if (frame.startsWith(":")) {
        report.heartbeats += 1;
        continue;
      }
      const evName = (frame.match(/^event: (.+)$/m) || [])[1] || "message";
      const data = (frame.match(/^data: (.+)$/m) || [])[1] || "";
      report.events.push({ name: evName, atMs: Date.now() - t0, dataLen: data.length });
    }
  }
  await reader.cancel().catch(() => {});
  report.summary = `${report.events.length} رویداد · ${report.heartbeats} نبض · ${report.bytesIn}B در ${report.listenedMs}ms`;
  fs.writeFileSync("/home/z/my-project/download/PN-083/sse-live-witness.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ events: report.events, heartbeats: report.heartbeats, bytesIn: report.bytesIn }, null, 1));
  console.log("→ download/PN-083/sse-live-witness.json");
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
