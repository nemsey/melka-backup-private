// PN-083 — سنجش سیم (wire) با gzip و brotli روی کاتالوگ‌های کامل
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
  const H = { authorization: `Bearer ${token}` };
  const out = {};
  for (const [entity, ep] of [["M1", "/api/crm/arm-catalog/listings"], ["M2", "/api/crm/arm-catalog/requests"]]) {
    for (const enc of ["gzip", "gzip, deflate, br"]) {
      const t0 = Date.now();
      const res = await fetch(`${BASE}${ep}`, { headers: { ...H, "accept-encoding": enc } });
      const buf = await res.arrayBuffer(); // رمگشایی خودکار — wire را از هدر می‌خوانیم
      const wire = Number(res.headers.get("x-compressed-bytes") ?? res.headers.get("content-length") ?? buf.byteLength);
      out[`${entity}|${enc}`] = {
        ms: Date.now() - t0,
        encoding: res.headers.get("content-encoding"),
        wireBytes: wire,
        decodedBytes: buf.byteLength,
        source: res.headers.get("x-content-encoding-source"),
        streamChunked: res.headers.get("x-stream-chunked"),
      };
      console.log(entity, `[${enc}] →`, out[`${entity}|${enc}`].ms + "ms", "· wire≈" + wire + "B",
        "· decoded=" + buf.byteLength + "B", "· enc=" + out[`${entity}|${enc}`].encoding,
        "· src=" + out[`${entity}|${enc}`].source, out[`${entity}|${enc}`].streamChunked || "");
    }
  }
  fs.writeFileSync("/home/z/my-project/download/PN-083/wire-compression.json", JSON.stringify(out, null, 2));
  console.log("→ download/PN-083/wire-compression.json");
}
main().catch((e) => { console.error(e); process.exit(1); });
