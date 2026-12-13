// probe-login-shape.cjs — کاوش شکل درست اندپوینت ورود v2 (کلانشهر/رویال‌ملک)
const API = "https://api.kalanshahr.com";

async function post(path, body, headers = {}) {
  try {
    const res = await fetch(`${API}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let j = null; try { j = JSON.parse(text); } catch {}
    console.log(`POST ${path} ${JSON.stringify(Object.keys(body))}: HTTP ${res.status} — ${text.slice(0, 220).replace(/\s+/g, " ")}`);
    return { status: res.status, j, text };
  } catch (e) { console.log(`POST ${path}: ERR ${e.message}`); return null; }
}

async function get(path) {
  try {
    const res = await fetch(`${API}${path}`, { headers: { Accept: "application/json" } });
    const text = await res.text();
    console.log(`GET ${path}: HTTP ${res.status} — ${text.slice(0, 160).replace(/\s+/g, " ")}`);
    return { status: res.status, text };
  } catch (e) { console.log(`GET ${path}: ERR ${e.message}`); return null; }
}

(async () => {
  // ۱) بدنهٔ خالی — پیام اعتبارسنجی دقیق‌تر؟
  await post("/api/v1/user/login", {});
  // ۲) فقط موبایل
  await post("/api/v1/user/login", { phoneNumber: "09148412583" });
  // ۳) موبایل + رمز ساختگی (بدون راز واقعی — فقط برای دیدن شکل خطا)
  await post("/api/v1/user/login", { phoneNumber: "09148412583", password: "test-invalid-123" });
  // ۴) کاندیدهای اندپوینت ورود
  for (const p of ["/api/v1/user/login/otp", "/api/v1/user/otp", "/api/v1/user/request-otp", "/api/v1/auth/login", "/api/v1/user/login-by-code"]) {
    await get(p);
  }
  // ۵) اسکیمای اندپوینت ورود — شاید GET راهنمای dtos بدهد؟
  await get("/api/v1/user/login");
  // ۶) حساب‌های عمومی مرتبط (X-Site-Token?) — مستندات departments.ts گفت account/* با X-Site-Token
  await get("/api/v1/account");
  await post("/api/v1/account/login", { phoneNumber: "09148412583", password: "test-invalid-123" });
})();
