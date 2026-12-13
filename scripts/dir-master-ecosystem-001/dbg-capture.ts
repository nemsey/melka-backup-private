import type { MotherSessionMaterial } from "/home/z/my-project/src/lib/integrations/jahat/session-vault.ts";
const panelHtml = `<!doctype html><html><body>پنل
<script>
fetch('/api/v1/user/owner/getList').then(r=>r.json()).then(d=>{document.body.dataset.o='ok'}).catch(()=>{});
fetch('/api/v1/account/request/list').then(r=>r.json()).then(d=>{document.body.dataset.q='ok'}).catch(()=>{});
</script></body></html>`;
const server = Bun.serve({
  port: 0,
  fetch: (req) => {
    const url = new URL(req.url);
    const authed = (req.headers.get("cookie") ?? "").includes("jahat_session=s1");
    if (url.pathname === "/api/v1/user/owner/getList") return authed ? Response.json({ data: [{ estateCode: 1, ownerName: "o", ownerMobile: "09" }] }) : new Response("{}", { status: 401 });
    if (url.pathname === "/api/v1/account/request/list") return authed ? Response.json({ data: [{ requestCode: 2, customerName: "c", customerMobile: "09" }] }) : new Response("{}", { status: 401 });
    return new Response(panelHtml, { headers: { "content-type": "text/html" } });
  },
});
const { JAHAT_DEPARTMENTS } = await import("/home/z/my-project/src/lib/integrations/jahat/departments.ts");
const original = { ...JAHAT_DEPARTMENTS.kalanshahr };
(JAHAT_DEPARTMENTS as unknown as Record<string, unknown>).kalanshahr = { ...original, apiBase: `http://127.0.0.1:${server.port}`, website: `http://127.0.0.1:${server.port}` };
const material: MotherSessionMaterial = {
  cookies: [{ name: "jahat_session", value: "s1", domain: "127.0.0.1", path: "/", expires: -1, httpOnly: false, secure: false }],
  localStorage: { accessToken: "tok" }, token: "tok",
  obtainedAt: Date.now(), expiresAt: Date.now() + 600000, via: "owner-bootstrap",
};
const { jahatHeadlessWithMotherSessionWith } = await import("/home/z/my-project/src/lib/integrations/jahat/headless-jahat.ts");
const pw = (await import("playwright")) as { chromium: { launch: (o?: { headless?: boolean }) => Promise<import("playwright").Browser> } };
for (let i = 0; i < 3; i++) {
  const res = await jahatHeadlessWithMotherSessionWith(JAHAT_DEPARTMENTS.kalanshahr, material, pw.chromium);
  await new Promise((r) => setTimeout(r, 50));
  if (res.ok) console.log(`run ${i}: ok | ownerRows=${res.captured.ownerRows.length} requestRows=${res.captured.requestRows.length}`);
  else console.log(`run ${i}: fail state=${res.state}`);
}
(JAHAT_DEPARTMENTS as unknown as Record<string, unknown>).kalanshahr = original;
server.stop(true);
