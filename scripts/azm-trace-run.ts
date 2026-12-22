/** اجرای کشف AZM با شنود fetch — کدام درخواست گیر می‌کند؟ */
const origFetch = globalThis.fetch;
globalThis.fetch = (async (url: any, init?: any) => {
  const u = String(url).slice(0, 110);
  const t0 = Date.now();
  const p = origFetch(url, init);
  const timer = setTimeout(() => console.log(`!! STILL WAITING >60s: ${init?.method ?? "GET"} ${u}`), 60_000);
  try {
    const res = await p;
    clearTimeout(timer);
    console.log(`>> ${init?.method ?? "GET"} ${u} → ${res.status} (${Date.now() - t0}ms)`);
    return res;
  } catch (e) {
    clearTimeout(timer);
    console.log(`>> ${init?.method ?? "GET"} ${u} → ERROR (${Date.now() - t0}ms) ${String(e).slice(0, 60)}`);
    throw e;
  }
}) as typeof globalThis.fetch;

const { runJahatOwnerDiscovery } = await import("../src/lib/integrations/jahat/owner-discovery");
console.log(`START ${new Date().toISOString()}`);
const res = await runJahatOwnerDiscovery(null, "azarmelk", { source: "manual" });
console.log("RESULT:", JSON.stringify(res, null, 2));
process.exit(0);
