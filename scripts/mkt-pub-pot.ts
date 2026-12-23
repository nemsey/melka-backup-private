import { mktFetch } from "../src/lib/integrations/melketun/mkt-relay-transport";
async function main() {
  for (const url of ["https://melketun.app/P/POT4387", "https://melketun.app/P/POT994"]) {
    const r = await mktFetch(url, { headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0" }, redirect: "manual", timeoutMs: 30000 }).catch((e) => null);
    if (!r) { console.log(url, "→ ERR"); continue; }
    const m = (r.text ?? "").match(/<div[^>]*id="app"[^>]*data-page="([^"]*)"/);
    let info = `title=${((r.text ?? "").match(/<title>(.*?)<\/title>/)?.[1] ?? "?").slice(0, 80)}`;
    if (m) {
      const pg = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, "&"));
      info = `component=${pg.component} props=[${Object.keys(pg.props ?? {}).join(",")}]`;
      const props = pg.props ?? {};
      for (const [k, v] of Object.entries(props)) {
        if (v && typeof v === "object") info += `\n   ${k}=${JSON.stringify(v).slice(0, 500)}`;
        else if (typeof v === "string" && v) info += `\n   ${k}=${v.slice(0, 120)}`;
      }
    }
    console.log(`${url} → ${r.status} ${info}`);
  }
}
main();
