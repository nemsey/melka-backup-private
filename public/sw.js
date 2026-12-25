/* Service Worker — ملکا (اکوسیستم هوشمند ملک ایران) (نسخهٔ ۷ — پایدار + شاهد بیلد P6519)
   PN-031-E (دستور مالک ۱۴۰۵/۰۷/۲۳ · «حالت آفلینی را در اپلیکیشن حذف کن»):
   - حالت آفلاین حذف شد: دیگر هیچ پوستهٔ آفلاین (offline.html)، هیچ جانشین کش
     برای ناوبری، و هیچ پاسخ ساختگی OFFLINE برای API وجود ندارد.
   - سرور در دسترس نباشد؟ خطای واقعی مرورگر دیده می‌شود — صدق، نه پوشش آفلاین.
   - HTML و صفحات و اسکریپت‌های Next: همیشه شبکه (network-only) → هرگز HTML کهنه Serve نمی‌شود
   - کش فقط برای فایل‌های تغییرناپذیر (فونت/آیکن/مانیفست)
   - به‌روزرسانی خودکار SW با skipWaiting + clients.claim
   - پاک‌سازی کامل کش‌های نسخه‌های قدیمی (v1/v2 و کش‌های آفلاین قبلی) هنگام فعال‌سازی */

/* P6519 (دستور شورا — BLOCK B): نسخه‌بندی کش با BUILD_ID زنده.
   نام کش = "melk-dash-v7-<buildId>-static"؛ buildId از /api/version خوانده
   می‌شود ⇒ هر بیلد تازه، کش تازهٔ خودش را می‌سازد و activate کش‌های بیلدهای
   قبلی را پاک می‌کند. اگر endpoint در دسترس نباشد، برچسب "unknown"
   (رفتار عین نسخهٔ قبل). HTML همچنان هرگز کش نمی‌شود (network-only). */
const BASE_VERSION = "melk-dash-v7";

/* DIR-CSS-RESILIENCE-001 — کش runtime چانک‌های هش‌محور (/_next/static/):
 * پایدار و هرگز در activate پاک نمی‌شود (آدرس چانک = هش محتوا ⇒ بایت‌های کش
 * همیشه معتبرند). یک‌بار لود موفق = دیگر هرگز صفحهٔ بی‌استایل، حتی با پراکسی خراب. */
const RUNTIME_CHUNK_CACHE = "melk-dash-rt-chunks-v1";

/* نام کش ایستا — پس از نخستین resolveVersionTag با BUILD_ID واقعی جایگزین می‌شود */
let STATIC_CACHE = `${BASE_VERSION}-unknown-static`;

let versionPromise = null;

/* خواندن BUILD_ID زنده از شاهد سرور — با گارد اعتبارسنجی (مقدار خارج از الگو هرگز پذیرفته نمی‌شود) */
async function resolveVersionTag() {
  try {
    const res = await fetch("/api/version", { cache: "no-store" });
    if (res.ok) {
      const j = await res.json();
      if (j && typeof j.buildId === "string" && /^[A-Za-z0-9_.-]{1,64}$/.test(j.buildId)) {
        STATIC_CACHE = `${BASE_VERSION}-${j.buildId}-static`;
        return;
      }
    }
  } catch {
    /* سرور در دسترس نیست — همان برچسب unknown می‌ماند (رفتار ایمن نسخهٔ قبل) */
  }
}

function ensureVersionResolved() {
  if (!versionPromise) versionPromise = resolveVersionTag();
  return versionPromise;
}

/* فقط دارایی‌های واقعاً تغییرناپذیر — بدون HTML و بدون چانک‌های Next
   (PN-031-E: offline.html از فهرست حذف شد — پوستهٔ آفلاین دیگر وجود ندارد) */
const IMMUTABLE_ASSETS = [
  "/manifest.json",
  "/icons/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-192.png",
  "/icons/maskable-512.png",
  "/icons/favicon.png",
  "/fonts/Vazirmatn-arabic-400.woff2",
  "/fonts/Vazirmatn-arabic-500.woff2",
  "/fonts/Vazirmatn-arabic-700.woff2",
  "/fonts/Vazirmatn-arabic-800.woff2",
  "/fonts/Vazirmatn-latin-400.woff2",
  "/fonts/Vazirmatn-latin-500.woff2",
  "/fonts/Vazirmatn-latin-700.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    ensureVersionResolved()
      .then(() => caches.open(STATIC_CACHE))
      .then((cache) =>
        Promise.allSettled(IMMUTABLE_ASSETS.map((asset) => cache.add(asset)))
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  /* حذف هر کشی که متعلق به نسخه جاری نیست — شامل melk-dash-v1 که عامل صفحه سفید بود
     و کش‌های آفلاین بیلدهای قبلی (offline.html کش‌شده) که PN-031-E پاکشان می‌کند */
  event.waitUntil(
    ensureVersionResolved()
      .then(() => caches.keys())
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE && k !== RUNTIME_CHUNK_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
      .then(() =>
        self.clients.matchAll({ type: "window" }).then((clients) => {
          clients.forEach((client) => client.navigate(client.url).catch(() => {}));
        })
      )
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  /* فقط GET همسان‌مبدأ */
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  /* رابط‌های برنامه‌نویسی: همیشه شبکه؛ داده حساس هرگز کش نمی‌شود
     (PN-031-E: پاسخ ساختگی آفلاین 503 حذف شد — خطای واقعی شبکه دیده می‌شود) */
  if (url.pathname.startsWith("/api/")) {
    /* عمداً respondWith نمی‌کنیم — درخواست مستقیم به شبکه می‌رود */
    return;
  }

  /* DIR-CSS-RESILIENCE-001 (لایهٔ ۱) — چانک‌های هش‌محور Next: شبکه‌اول + کش پشتیبان.
   * ریشهٔ «اپ سیاه‌وسفید + به‌هم‌ریخته»: چانک CSS اصلی (۲۶۱KB) در مسیر پراکسی
   * پیش‌نمایش گاه‌بار می‌شکند (403 FCCommonError گذرا — هم‌خانوادهٔ
   * ERR_INVALID_RESPONSE). آدرس چانک = هش محتوا ⇒ پاسخ کش همیشه معتبر است:
   * شبکه سالم → پاسخ تازه + ذخیره در کش؛ شبکه شکسته → سرو از کش پایدار.
   * (نه پاسخ ساختگی آفلاین — قانون PN-031-E؛ خطای واقعی 504 تا نگهبان
   * layout خودش تلاش مجدد کند — لایهٔ ۲). */
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(RUNTIME_CHUNK_CACHE)
              .then((cache) => cache.put(request, clone))
              .catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(request).then(
            (cached) =>
              cached ||
              new Response("", {
                status: 504,
                statusText: "chunk unavailable (DIR-CSS-RESILIENCE-001)",
              })
          )
        )
    );
    return;
  }

  /* فایل‌های تغییرناپذیر (فونت/آیکن): cache-first مجاز */
  if (
    IMMUTABLE_ASSETS.includes(url.pathname) ||
    url.pathname.startsWith("/fonts/") ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(
      ensureVersionResolved()
        .then(() => caches.match(request))
        .then(
          (cached) =>
            cached ||
            fetch(request).then((res) => {
              if (res.ok) {
                const clone = res.clone();
                caches.open(STATIC_CACHE).then((cache) => cache.put(request, clone));
              }
              return res;
            })
        )
    );
    return;
  }

  /* هر چیز دیگر — به‌ویژه HTML و /_next/... : فقط شبکه
     (PN-031-E: HTML هرگز کش نمی‌شود؛ جانشین آفلاین ناوبری حذف شد —
     سرور در دسترس نباشد، خطای واقعی مرورگر نمایش داده می‌شود) */
  /* عمداً respondWith نمی‌کنیم — ناوبری مستقیم به شبکه می‌رود */
});

/* پیام ریست کش از دکمه «ریست اتصال» */
self.addEventListener("message", (event) => {
  if (event.data === "RESET_CACHES") {
    caches.keys().then((keys) => keys.map((k) => caches.delete(k)));
  }
});
