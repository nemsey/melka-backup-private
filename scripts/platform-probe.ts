/** پروب پلتفرم مادر jahatCRM — آژانس‌های کاربر و سوییچ */
import { readMotherSession } from "../src/lib/integrations/jahat/session-vault";
const azm = await readMotherSession(null, "azarmelk");
const at = azm?.token;
if (!at) { console.log("no token"); process.exit(1); }

async function call(label: string, method: string, path: string, body?: unknown) {
  try {
    const r = await fetch(`https://app.jahatcrm.ir${path}`, {
      method, headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${at}` },
      body: body ? JSON.stringify(body) : undefined, cache: "no-store",
    });
    const text = await r.text();
    console.log(`${label}: HTTP ${r.status} — ${text.slice(0, 500)}`);
    return { status: r.status, text };
  } catch (e) { console.log(`${label}: NET ERROR ${String(e).slice(0, 60)}`); return { status: 0, text: "" }; }
}

await call("GET platform/auth/agencies", "GET", "/api/v1/platform/auth/agencies");
await call("POST platform/auth/agencies", "POST", "/api/v1/platform/auth/agencies", {});
await call("GET platform/billing/summary", "GET", "/api/v1/platform/billing/summary");
await call("GET guide/me", "GET", "/api/v1/guide/me");
process.exit(0);
