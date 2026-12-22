/**
 * DIR-MKT-EXPAND-002 · گام اول — شکار باندل JS پنل آذرملک:
 * آیا UI خود سامانه برای «درخواست مشتری» ستون کد دارد؟
 * تمام چانک‌های JS صفحهٔ پنل واکشی و برای واژه‌های کد/درخواست گشته می‌شوند.
 */
const OUT = "scripts/dir-mkt-expand-002/step1-bundle-code-hunt.json";

async function main(): Promise<void> {
  // صفحهٔ پنل کاربر (Next.js) — نام چانک‌ها از HTML
  const html = await fetch("https://azarmelk.com/user-panel", { headers: { "User-Agent": "Mozilla/5.0" } }).then((r) => r.text());
  const chunks = [...html.matchAll(/\/_next\/static\/[^"']+\.js/g)].map((m) => m[0]);
  const uniq = [...new Set(chunks)];
  console.log("chunk count:", uniq.length);

  const findings: Array<{ chunk: string; hits: string[] }> = [];
  // الگوهای کد در بافت درخواست (فارسی + انگلیسی)
  const patterns = [
    /requestCode/gi, /request_code/gi, /کد\s*درخواست/g, /trackingNumber/gi,
    /trackNumber/gi, /orderNumber/gi, /requestNo/gi, /reqCode/gi,
  ];
  for (const chunk of uniq.slice(0, 40)) {
    const url = `https://azarmelk.com${chunk}`;
    try {
      const js = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } }).then((r) => r.text());
      const hits: string[] = [];
      for (const p of patterns) {
        const m = js.match(p);
        if (m && m.length > 0) hits.push(`${p.source}: ${m.length}×`);
      }
      // بافت هر برخورد — ۱۲۰ نویسه پیرامون
      if (hits.length > 0) {
        const ctx: string[] = [];
        for (const p of patterns) {
          const re = new RegExp(p.source, p.flags.includes("g") ? p.flags : p.flags + "g");
          let m: RegExpExecArray | null; let n = 0;
          while ((m = re.exec(js)) !== null && n < 3) {
            ctx.push(js.slice(Math.max(0, m.index - 100), m.index + 130).replace(/\s+/g, " "));
            n++;
          }
        }
        findings.push({ chunk, hits, contexts: ctx.slice(0, 9) });
        console.log("HIT:", chunk, hits.join(" · "));
      }
    } catch { /* chunk بعدی */ }
  }
  const { writeFileSync } = await import("node:fs");
  writeFileSync(OUT, JSON.stringify({ chunksScanned: uniq.length, findings }, null, 2), "utf8");
  console.log("saved →", OUT, "· findings:", findings.length);
}
main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
