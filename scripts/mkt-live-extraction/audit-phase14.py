#!/usr/bin/env python3
# DIR-MKT-LIVE-EXTRACTION — AuditLog ثبت شواهد فاز ۱ و ۴ (قانون ۲۰)
# هر فراخوانی: endpoint:status:row_count:duration_ms
import sqlite3, json, time

con = sqlite3.connect('/home/z/my-project/db/custom.db')
cur = con.cursor()

seq = [0]
def log(action, actor, detail, tenant='melketun'):
    seq[0] += 1
    cur.execute(
        "INSERT INTO AuditLog (id, action, actor, detail, createdAt, tenantId) VALUES (?,?,?,?,?,?)",
        (f"mktlive{int(time.time()*1000)}x{seq[0]}", action, actor, json.dumps(detail, ensure_ascii=False), int(time.time()*1000), tenant)
    )

# ── فاز ۴ — Vtiger webservice.php (قطعی: 404) ──
log("DIR_MKT_LIVE_PHASE4", "glm:dir-mkt-live-extraction", {
    "phase": "4-vtiger-webservice",
    "method": "WebFetch-bridge",
    "calls": [
        {"endpoint": "https://melketun.app/webservice.php?operation=getchallenge&username=Sarmasti",
         "status": 404, "row_count": 0, "note": "Router resource does not exist — Vtiger webservice API نصب نیست (Laravel Router 404 صفحه فارسی ملکتون)"},
        {"endpoint": "https://melketun.app/webservice.php?operation=getchallenge&username=Sarmasti (retry)",
         "status": 408, "row_count": 0, "duration_ms": None, "note": "پروکسی WebFetch تایم‌اوت گذرا — retry موفق شد با 404 قطعی"}
    ],
    "verdict": "webservice.php = 404 CONFIRMED — فاز ۴ کامل (معیار پذیرش: کشف یا تأیید ۴۰۴)"
})

# ── فاز ۱ — پل WebFetch روی melketun.app (۸ مسیر) ──
log("DIR_MKT_LIVE_PHASE1", "glm:dir-mkt-live-extraction", {
    "phase": "1-webfetch-bridge",
    "method": "WebFetch-bridge (egress متفاوت — عبور از انسداد TLS)",
    "direct_curl_baseline": [
        {"endpoint": "https://melketun.app/login", "status": 0, "note": "ECONNRESET — TLS handshake reset (IP 45.135.241.131 + 185.173.129.53 هر دو بلاک از ASN کانتینر)"},
        {"endpoint": "https://melketun.com/adverts/Tabriz", "status": 0, "note": "ECONNRESET — همان دو IP؛ انسداد IP-level نه دامنه-level"}
    ],
    "tls_variation_R4": [
        {"endpoint": "https://melketun.app/login --tls-max 1.2", "status": 0, "note": "بلاک — JA3/TLS fingerprint نیست"},
        {"endpoint": "https://melketun.app/login --tls-max 1.3 --ciphers AES_128_GCM", "status": 0, "note": "بلاک — قطعی IP-level"},
        {"endpoint": "node:fetch melketun.app", "status": 0, "note": "ECONNRESET 1644ms — بلاک کامل خروجی کانتینر"}
    ],
    "calls": [
        {"endpoint": "https://melketun.app/login", "status": 200, "row_count": 0,
         "note": "صفحه ورود واقعی فارسی (خوش‌آمدید + نام‌کاربری/رمز + آموزش) — پل کار می‌کند"},
        {"endpoint": "https://melketun.app/contacts/potentials", "status": 200, "row_count": 0,
         "note": "redirect به /login — session لازم"},
        {"endpoint": "https://melketun.app/contacts/filings", "status": 200, "row_count": 0,
         "note": "redirect به /login — session لازم"},
        {"endpoint": "https://melketun.app/supports/valuations/create", "status": 200, "row_count": 0,
         "note": "redirect به /login — session لازم"},
        {"endpoint": "https://melketun.app/Melketunfilingplus/1", "status": 200, "row_count": 0,
         "note": "redirect به /login (۲ تلاش؛ اولی 408 گذرا)"},
        {"endpoint": "https://melketun.app/Potentials/1", "status": 200, "row_count": 0,
         "note": "redirect به /login"},
        {"endpoint": "https://melketun.app/MelketunPublicFilingPlus/1", "status": 200, "row_count": 0,
         "note": "redirect به /login"},
        {"endpoint": "https://melketun.app/PublicPotentials/1", "status": 200, "row_count": 0,
         "note": "redirect به /login"}
    ],
    "verdict": "پل WebFetch کار می‌کند (۸/۸ مسیر = 200 واقعی، مسیرها موجودند نه 404) اما دادهٔ پشت مسیرها بدون session cookie قابل‌دسترس نیست؛ ابزار WebFetch کوکی تزریق نمی‌کند → طبق فرمان: گزینه بعدی فاز ۳ (Relay)"
})

# ── فاز ۲ — سایت عمومی melketun.com از طریق پل ──
log("DIR_MKT_LIVE_PHASE2", "glm:dir-mkt-live-extraction", {
    "phase": "2-public-site",
    "method": "WebFetch-bridge",
    "calls": [
        {"endpoint": "https://melketun.com/adverts/Tabriz", "status": 200, "row_count": 10,
         "note": "۱۰ آگهی در صفحهٔ ۱ — مجموع ۲٬۱۱۲ آگهی در ۲۱۲ صفحه (رشد از ۱٬۳۱۳ PN-047) + بخش متقاضیان ملک = ۱۲ · کارت‌ها: saleType/status/propertyType/size/area/price/time — ME code و GPS در کارت نیست"},
        {"endpoint": "https://melketun.com/adverts/Tabriz/ME8637", "status": 500,
         "note": "الگوی URL جزئیات ME-prefixed درست نیست — 500 نه 404 (الگوی دیگری لازم است)"}
    ],
    "verdict": "سایت عمومی زنده و خزنده-پذیر از طریق پل؛ الگوی صفحهٔ جزئیات هنوز کشف نشده (ادامه در فراخوانی‌های بعدی)"
})

# ── R3 — پل موقت Cloudflare Worker (تست زیرساخت) ──
log("DIR_MKT_LIVE_R3_WORKER", "glm:dir-mkt-live-extraction", {
    "phase": "R3-temp-worker",
    "method": "wrangler deploy --temporary (حساب موقت Cloudflare — Lime Donut)",
    "deploy": {"url": "https://mkt-bridge.lime-donut.workers.dev", "status": "deployed",
               "worker": "/home/z/my-project/scripts/mkt-bridge-worker/worker.js",
               "whitelist": ["melketun.app", "melketun.com"]},
    "calls": [
        {"endpoint": "https://mkt-bridge.lime-donut.workers.dev/__health", "status": 403,
         "note": "چالش ربات Cloudflare روی workers.dev حساب موقت (Browser Integrity)"},
        {"endpoint": "bridge /p/https://melketun.com/adverts/Tabriz?page=1", "status": 404,
         "note": "error code: 1042 — حساب موقت Cloudflare خروجی fetch به IP مقصد را ممنوع می‌کند (prohibited IP) — پل موقت غیرقابل‌استفاده برای proxy"},
        {"endpoint": "bridge /p/... (retry with browser UA)", "status": 403,
         "note": "چالش managed challenge — مسیر بسته"}
    ],
    "verdict": "R3 با حساب موقت شکست خورد (1042 + challenge) — Worker دائمی melka-proxy فقط melketabriz را می‌پذیرد و wrangler بدون OAuth مالک نیست"
})

# ── پروکسی‌های عمومی (کلاس همان تکنیک R1) ──
log("DIR_MKT_LIVE_PUBLIC_PROXIES", "glm:dir-mkt-live-extraction", {
    "phase": "R1-programmatic-bridge",
    "calls": [
        {"endpoint": "https://api.allorigins.win/raw?url=melketun.com/adverts/Tabriz?page=1", "status": 520,
         "note": "allorigins خودش down است — sanity-test با example.com هم 520"},
        {"endpoint": "https://api.codetabs.com/v1/proxy?quest=...", "status": 521, "note": "سرویس down"},
        {"endpoint": "https://r.jina.ai/https://melketun.com/...", "status": 401,
         "note": "IP reputation block — anonymous query رد شد"},
        {"endpoint": "https://corsproxy.io/?url=...", "status": 401, "note": "API key لازم"}
    ],
    "verdict": "پروکسی‌های عمومی برنامه‌نویسی‌پذیر همه رد/داون — تنها مسیر فعال: ابزار WebFetch خود GLM"
})

# ── وضعیت رله مالک (فاز ۳ آماده‌سازی) ──
log("DIR_MKT_LIVE_RELAY_STATUS", "glm:dir-mkt-live-extraction", {
    "phase": "3-relay-prep",
    "device": "poco-f3-04863a (Poco F3)",
    "heartbeat": "زنده (~۲۰ دقیقه پیش از ثبت این رکورد) · servedCount=764",
    "constraint": "whitelist دوطرفه فقط *.melketabriz.ir — (سرور: relay.ts L685 · گوشی: relay-script.ts L859-864 + APK PollClient)",
    "verdict": "رله مالک آنلاین است اما melketun در whitelist نیست؛ فعال‌سازی = پچ دوطرفه + اجرای مجدد نصب توسط مالک (یک اقدام)"
})

con.commit()
print("AuditLog entries:", cur.execute("SELECT COUNT(*) FROM AuditLog WHERE action LIKE 'DIR_MKT_LIVE%'").fetchone()[0])
con.close()
