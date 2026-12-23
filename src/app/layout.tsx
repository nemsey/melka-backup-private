import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/toaster";
import { getBuildWitness } from "@/lib/build-witness";
import "./globals.css";

/* ═══════════════════════════════════════════════════════════════════════════
 * PN-014/C2 — بهبود LCP: پیش‌بارگذاری فونت + CSS حیاتی درون‌خطی اسپلش بوت
 * ---------------------------------------------------------------------------
 * دو مانع آخرِ «نخستین رنگ» روی مسیر / برطرف می‌شود:
 *   ۱) فونت وزیرمتن با @font-face از دل CSS کشف می‌شد (زنجیرهٔ: دانلود CSS →
 *      پارس → کشف فونت → دانلود). preload فونت عربی ۴۰۰ (متن) و ۸۰۰ (تیتر
 *      LCP «ملکا») موازی با CSS آغاز می‌شود.
 *   ۲) تا رسیدن CSS بیرونی، صفحهٔ سفید می‌ماند. استایل درون‌خطیِ حیاتی زیر
 *      همان اسپلشِ سرورِ ازپیش‌رندرشده را بی‌درنگ رنگ می‌کند (مرجع انتخابگر:
 *      data-melka-boot روی MelkaApp — پایدار در برابر تغییر کلاس‌های Tailwind).
 * مقادیر رنگ عین متغیرهای تم روشنِ globals.css هستند (روشن = پیش‌فرض رسمی)؛
 * پس از رسیدن CSS کامل، Tailwind حکم را به‌طور کامل به دست می‌گیرد.
 * ═══════════════════════════════════════════════════════════════════════════ */
const CRITICAL_BOOT_CSS = `
html{background:oklch(.978 .005 190)}
/* DIR-SCROLL-ESCAPE-001 (گام پنجم مالک) — بومِ بوت هم تم را دنبال می‌کند:
 * در تم تاریک پس‌زمینهٔ بوم/اسکرول هرگز سفید نمی‌شود (ریشهٔ «صفحهٔ سفید») */
html.dark{background:oklch(.235 .018 205)}
@media (prefers-color-scheme:dark){html:not(.light){background:oklch(.235 .018 205)}}
[data-melka-boot]{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:oklch(.978 .005 190);font-family:Vazirmatn,system-ui,sans-serif}
html.dark [data-melka-boot]{background:oklch(.235 .018 205)}
[data-melka-boot] [role="status"]{display:flex;flex-direction:column;align-items:center;gap:12px}
[data-melka-boot] h1{margin:0;font-size:1.5rem;line-height:2rem;font-weight:800;color:oklch(.51 .095 194)}
[data-melka-boot] p{margin:0;font-size:14px;color:oklch(.5 .025 200)}
[data-melka-boot] p+p{font-size:12px;color:oklch(.5 .025 200/.8)}
[data-melka-boot] .melka-boot-logo{width:64px;height:64px;border-radius:16px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#0d9488,#14b8a6,#06b6d4);box-shadow:0 20px 25px -5px oklch(.51 .095 194/.25)}
[data-melka-boot] .melka-boot-logo svg{width:32px;height:32px;color:#fff;animation:melka-critical-spin 1s linear infinite}
@keyframes melka-critical-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){[data-melka-boot] .melka-boot-logo svg{animation:none}}
`;

/* ═══════════════════════════════════════════════════════════════════════════
 * DIR-CSS-RESILIENCE-001 (گام اول مالک · ۲ دی ۱۴۰۵) — لایهٔ ۳: تم پشتیبان
 * ---------------------------------------------------------------------------
 * ریشهٔ «اپ سیاه‌وسفید + به‌هم‌ریخته»: چانک CSS اصلی (۲۶۱KB هش‌محور) در مسیر
 * «گوشی مالک ← پراکسی پیش‌نمایش» گاه‌بار می‌شکند (403 FCCommonError گذرا —
 * هم‌خانوادهٔ ERR_INVALID_RESPONSE). HTML/JS/فونت‌ها می‌رسند ⇒ DOM کامل ولی
 * بی‌استایل: فونت سیستمی، کارت‌های خاکستری، بدون رنگ برند.
 *
 * این لایه فقط زمانی فعال می‌شود که نگهبانِ لایهٔ ۲ شکست CSS را تأیید کند و
 * کلاس «melka-css-fallback» روی <html> بگذارد — در حالت سالم صفر اثر بر ظاهر
 * واقعی (قانون عدم مداخله). مقادیر عین توکن‌های hex globals.css هستند.
 * ═══════════════════════════════════════════════════════════════════════════ */
const CSS_THEME_FALLBACK = `
/* توکن‌های تم روشن — عین globals.css */
html.melka-css-fallback{--radius:1rem;--background:#f4f9f8;--foreground:#102627;--card:#ffffff;--card-foreground:#102627;--popover:#ffffff;--popover-foreground:#102627;--primary:#007675;--primary-foreground:#f3fcfb;--secondary:#e8f3f2;--secondary-foreground:#1c4544;--muted:#eaf2f1;--muted-foreground:#536869;--accent:#fee9d5;--accent-foreground:#663c1c;--destructive:#e40015;--border:#d7e2e1;--input:#d7e2e1;--ring:#008685}
/* توکن‌های تم تاریک — عین globals.css (next-themes کلاس dark را می‌گذارد) */
html.melka-css-fallback.dark{--background:#142122;--foreground:#dfebe9;--card:#1c2b2c;--card-foreground:#dfebe9;--popover:#1c2b2c;--popover-foreground:#dfebe9;--primary:#46ccc2;--primary-foreground:#012525;--secondary:#29383a;--secondary-foreground:#dfebe9;--muted:#273436;--muted-foreground:#8b9898;--accent:#4f3724;--accent-foreground:#fdd7ac;--destructive:#d33a3c;--border:#314042;--input:#314042;--ring:#16afa5}
/* پیش از اجرای JS تم: پیروی از سیستم (همان رویکرد بوت حیاتی) */
@media (prefers-color-scheme:dark){html.melka-css-fallback:not(.light){--background:#142122;--foreground:#dfebe9;--card:#1c2b2c;--card-foreground:#dfebe9;--popover:#1c2b2c;--popover-foreground:#dfebe9;--primary:#46ccc2;--primary-foreground:#012525;--secondary:#29383a;--secondary-foreground:#dfebe9;--muted:#273436;--muted-foreground:#8b9898;--accent:#4f3724;--accent-foreground:#fdd7ac;--destructive:#d33a3c;--border:#314042;--input:#314042;--ring:#16afa5}}
/* پایه‌های چیدمان/فونت تا صفحه «به‌هم‌ریخته» نباشد (شبیه preflight) */
html.melka-css-fallback *{box-sizing:border-box}
html.melka-css-fallback body{margin:0;min-height:100vh;font-family:Vazirmatn,system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--background);color:var(--foreground);line-height:1.7}
html.melka-css-fallback h1,html.melka-css-fallback h2,html.melka-css-fallback h3,html.melka-css-fallback h4,html.melka-css-fallback p,html.melka-css-fallback ul,html.melka-css-fallback ol,html.melka-css-fallback figure{margin:0}
html.melka-css-fallback ul,html.melka-css-fallback ol{padding:0;list-style:none}
html.melka-css-fallback img{max-width:100%}
html.melka-css-fallback .hidden{display:none}
`;

/* ═══════════════════════════════════════════════════════════════════════════
 * DIR-CSS-RESILIENCE-001 — لایهٔ ۲: نگهبان استایل‌شیت (مستقل از SW)
 * ---------------------------------------------------------------------------
 * پس از رویداد load با «پروب کلاس hidden» می‌سنجد که CSS واقعاً اعمال شده؛
 * اگر نه: ۳ بار خودکار با cache-buster (cssretry=) تلاش مجدد (پروب بعد از هر
 * تلاش). در شکست نهایی: فعال‌سازی تم پشتیبان (لایهٔ ۳) + روکش فارسی برند با
 * دکمهٔ «تلاش مجدد» — به‌جای صفحهٔ خام به‌هم‌ریخته. سبک ES5 — بدون وابستگی.
 * ═══════════════════════════════════════════════════════════════════════════ */
const CSS_WATCHDOG_JS = `
(function () {
  'use strict';
  var MAX_RETRY = 3;
  var RETRY_GAP_MS = 450;
  var LINK_TIMEOUT_MS = 8000;
  var ran = false;

  function log(msg) { try { console.log('[melka-css-watchdog] ' + msg); } catch (e) {} }

  function nextLinks() {
    var out = [], links = document.querySelectorAll('link[rel="stylesheet"]');
    for (var i = 0; i < links.length; i++) {
      if (links[i].href && links[i].href.indexOf('/_next/static/') !== -1) out.push(links[i]);
    }
    return out;
  }

  /* پروب اعمال استایل: کلاس hidden تیلویند display:none می‌سازد؛
     هر مقدار دیگری یعنی استایل‌شیت اصلی اعمال نشده است. */
  function stylesApplied() {
    try {
      var p = document.createElement('p');
      p.className = "hidden";
      p.setAttribute('aria-hidden', 'true');
      document.body.appendChild(p);
      var d = getComputedStyle(p).display;
      document.body.removeChild(p);
      return d === 'none';
    } catch (e) {
      return false;
    }
  }

  function engageFallback() { document.documentElement.classList.add('melka-css-fallback'); }
  function disengageFallback() { document.documentElement.classList.remove('melka-css-fallback'); }

  function bust(href, n) {
    var sep = href.indexOf('?') === -1 ? '?' : '&';
    return href + sep + 'cssretry=' + n + '-' + Date.now();
  }

  /* لینک تازه با cache-buster کنار لینک قدیمی (تعویض نکنیم — React مالک آن است) */
  function retryLink(oldLink, n) {
    return new Promise(function (resolve) {
      var done = false;
      var finish = function (ok) { if (done) return; done = true; resolve(ok); };
      var fresh = document.createElement('link');
      fresh.rel = 'stylesheet';
      fresh.setAttribute('data-melka-css-retry', String(n));
      fresh.href = bust(oldLink.href, n);
      fresh.onload = function () { finish(true); };
      fresh.onerror = function () { finish(false); };
      setTimeout(function () { finish(false); }, LINK_TIMEOUT_MS);
      document.head.appendChild(fresh);
    });
  }

  function overlayCss() {
    var st = document.createElement('style');
    st.textContent =
      '#melka-css-watchdog-overlay{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(20,33,34,.97);color:#dfebe9;font-family:Vazirmatn,system-ui,sans-serif;padding:24px;direction:rtl}' +
      '#melka-css-watchdog-overlay .mw-card{max-width:360px;width:100%;background:#1c2b2c;border:1px solid #314042;border-radius:16px;padding:28px 24px;text-align:center;box-shadow:0 24px 48px rgba(0,0,0,.6)}' +
      '#melka-css-watchdog-overlay .mw-logo{width:56px;height:56px;margin:0 auto 16px;border-radius:14px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#0d9488,#14b8a6,#06b6d4);color:#fff;font-weight:800;font-size:22px}' +
      '#melka-css-watchdog-overlay h2{margin:0 0 10px;font-size:17px;font-weight:800}' +
      '#melka-css-watchdog-overlay p{margin:0 0 18px;font-size:13px;line-height:2;color:#8b9898}' +
      '#melka-css-watchdog-overlay button{font-family:inherit;font-size:15px;font-weight:800;color:#012525;background:#46ccc2;border:0;border-radius:12px;padding:12px 28px;cursor:pointer}' +
      '#melka-css-watchdog-overlay button:active{background:#16afa5}' +
      '#melka-css-watchdog-overlay .mw-note{margin-top:16px;font-size:10px;color:#536869}';
    return st;
  }

  function showOverlay() {
    if (document.getElementById('melka-css-watchdog-overlay')) return;
    engageFallback();
    var ov = document.createElement('div');
    ov.id = 'melka-css-watchdog-overlay';
    ov.setAttribute('dir', 'rtl');
    ov.setAttribute('role', 'alertdialog');
    ov.setAttribute('aria-live', 'assertive');
    ov.setAttribute('aria-label', 'استایل برنامه بارگذاری نشد');
    ov.innerHTML =
      '<div class="mw-card">' +
      '<div class="mw-logo">م</div>' +
      '<h2>استایل برنامه بارگذاری نشد</h2>' +
      '<p>اتصال شبکه هنگام دریافت ظاهر ملکا ناقص ماند. ظاهر سادهٔ فعلی موقت است — با دکمهٔ زیر دوباره تلاش کنید.</p>' +
      '<button type="button">تلاش مجدد</button>' +
      '<p class="mw-note">ملکا — اکوسیستم هوشمند ملک ایران</p>' +
      '</div>';
    document.body.appendChild(overlayCss());
    document.body.appendChild(ov);
    var btn = ov.querySelector('button');
    if (btn) btn.addEventListener('click', function () { location.reload(); });
  }

  function hideOverlay() {
    var ov = document.getElementById('melka-css-watchdog-overlay');
    if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
    disengageFallback();
  }

  function attempt(n, links) {
    if (n > MAX_RETRY) {
      log('ناکام پس از ' + MAX_RETRY + ' تلاش — تم پشتیبان + روکش راهنمای فارسی');
      showOverlay();
      return;
    }
    log('تلاش مجدد ' + n + '/' + MAX_RETRY + ' با cache-buster');
    Promise.all(links.map(function (l) { return retryLink(l, n); })).then(function () {
      setTimeout(function () {
        if (stylesApplied()) {
          hideOverlay();
          log('استایل با موفقیت بازیابی شد');
          return;
        }
        setTimeout(function () { attempt(n + 1, nextLinks()); }, RETRY_GAP_MS);
      }, 150);
    });
  }

  function check() {
    if (stylesApplied()) { hideOverlay(); return; }
    var links = nextLinks();
    if (!links.length) {
      log('هیچ لینک CSS از Next یافت نشد');
      showOverlay();
      return;
    }
    engageFallback();
    attempt(1, links);
  }

  function runOnce() {
    if (ran) return;
    ran = true;
    setTimeout(check, 100);
  }

  if (document.readyState === 'complete') runOnce();
  else window.addEventListener('load', runOnce);
  /* سقف اضطراری: حتی اگر رویداد load به علتی صادر نشد */
  setTimeout(runOnce, 5000);
})();
`;

/* P6519 — شاهد نسخه در HTML خام: curl -s <لینک> | grep app-build-id
 * بدون لاگین و بدون اجرای JS قابل راستی‌آزمایی است (metadata سمت سرور رندر می‌شود).
 * در production مقادیر پخته‌شدهٔ همان بیلد؛ در dev مقدار زندهٔ dev-… */
const buildWitness = getBuildWitness();

export const metadata: Metadata = {
  // P6547/گام صفر-۲ — نام رسمی اپلیکیشن: «اکوسیستم هوشمند ملک ایران» · نام اختصاری: «ملکا»
  title: "اکوسیستم هوشمند ملک ایران (ملکا)",
  description:
    "اکوسیستم هوشمند ملک ایران — ملکا: لایه هوش تحلیلی و مدیریتی روی سامانه‌های MTB — داشبورد چندعامله با ایجنت‌های یادگیرنده برای معاملات و کارشناسان.",
  applicationName: "ملکا — اکوسیستم هوشمند ملک ایران",
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/icon.svg",
    apple: "/icons/icon-192.png",
  },
  // P6525 — ثالثاً: نصب اپلیکیشن (PWA) روی لینک publish — متاتگ‌های iOS/Apple
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ملکا",
  },
  formatDetection: {
    telephone: false,
  },
  other: {
    "app-build-id": buildWitness.buildId,
    "app-git-sha": buildWitness.gitSha,
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#007776" },
    { media: "(prefers-color-scheme: dark)", color: "#142122" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        {/* PN-014/C2 — پیش‌بارگذاری فونت‌های LCP: متن (۴۰۰) و تیتر «ملکا» (۸۰۰) —
            موازی با CSS، نه پس از کشف @font-face · crossorigin الزامی چون fetch فونت در حالت CORS است */}
        <link rel="preload" href="/fonts/Vazirmatn-arabic-400.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/Vazirmatn-arabic-800.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        {/* PN-014/C2 — CSS حیاتی درون‌خطی: رنگ نخست اسپلش بدون انتظار CSS بیرونی */}
        <style id="melka-critical-boot" dangerouslySetInnerHTML={{ __html: CRITICAL_BOOT_CSS }} />
        {/* DIR-CSS-RESILIENCE-001 (لایهٔ ۳) — تم پشتیبان: فقط با کلاس melka-css-fallback
            فعال می‌شود (نگهبانِ پایین می‌گذاردش) — در حالت سالم صفر اثر بر ظاهر واقعی */}
        <style id="melka-theme-fallback" dangerouslySetInnerHTML={{ __html: CSS_THEME_FALLBACK }} />
        {/* DIR-CSS-RESILIENCE-001 (لایهٔ ۲) — نگهبان استایل‌شیت: پروب اعمال + ۳ تلاش
            مجدد با cache-buster + روکش فارسی «تلاش مجدد» در شکست نهایی (مستقل از SW) */}
        <script id="melka-css-watchdog" dangerouslySetInnerHTML={{ __html: CSS_WATCHDOG_JS }} />
      </head>
      <body className="antialiased bg-background text-foreground min-h-screen">
        {/* قانون ۰۳۵-B/ج-۲: روشن پیش‌فرض + احترام به prefers-color-scheme (گزینهٔ «سیستم») */}
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
