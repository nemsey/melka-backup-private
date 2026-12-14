/**
 * DIR-DEPT-OWNER-DEEP-001 — پروب ۱۱: تحلیل پنل‌های مدیریتی (panel.kalanshahr.com و app.jahatcrm.ir)
 * کشف: فرم ورود دومرحله‌ای (رمز؟ OTP؟) + تمام اندپوینت‌های پنل + نقشهٔ دادهٔ مالک/درخواست
 */
async function getText(url: string, timeoutMs = 25000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function analyzePanel(name: string, url: string) {
  console.log(`\n${"═".repeat(66)}\n▶ ${name} — ${url}\n${"═".repeat(66)}`);
  const html = await getText(url);
  console.log(`  صفحهٔ ورود: ${html.length} bytes`);
  const chunks = [...html.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]);
  console.log(`  چانک‌ها: ${chunks.length}`);
  const endpoints = new Set<string>();
  const loginHints = new Set<string>();
  const storageKeys = new Set<string>();
  let analyzed = 0;
  for (const c of chunks.slice(0, 16)) {
    const full = c.startsWith("http") ? c : new URL(c, url).toString();
    try {
      const js = await getText(full);
      analyzed += 1;
      for (const m of js.matchAll(/["'`](\/api\/v[0-9]\/[a-zA-Z0-9/_\-{}.]+)["'`]/g)) endpoints.add(m[1]);
      for (const m of js.matchAll(/(password|otp|OTP|sendCode|verifyCode|refreshToken)[A-Za-z]*/g)) loginHints.add(m[0]);
      for (const m of js.matchAll(/localStorage\.(?:getItem|setItem)\(["'`]([^"'`]+)["'`]/g)) storageKeys.add(m[1]);
    } catch {
      /* چانک بعدی */
    }
  }
  console.log(`  چانک‌های تحلیل‌شده: ${analyzed}`);
  console.log("  اندپوینت‌های API:");
  for (const e of [...endpoints].sort()) console.log(`    · ${e}`);
  console.log(`  سرنخ‌های ورود: ${[...loginHints].slice(0, 20).join(" · ")}`);
  console.log(`  کلیدهای localStorage: ${[...storageKeys].slice(0, 15).join(" · ")}`);
}

async function main() {
  await analyzePanel("KSH-پنل", "https://panel.kalanshahr.com/auth/login");
  await analyzePanel("RLM-پنل", "https://panel.royalmelk.com/auth/login");
  await analyzePanel("jahatcrm (AZM)", "https://app.jahatcrm.ir/auth/login");
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
