#!/usr/bin/env python3
# DIR-TILES-PURGE-CUST-001 — بازکاربرد ترمیم‌های تست پس از بازیابی stash
# (reset-guard نسخهٔ کاری را پاک کرد؛ ترمیم‌های تستی که پس از stash دوم اعمال شده بودند دوباره نوشته می‌شوند)
import io

def fix(path, pairs):
    with io.open(path, encoding="utf-8") as f:
        s = f.read()
    for old, new in pairs:
        if old in s:
            s = s.replace(old, new)
            print(f"OK   {path} :: {old[:52]!r}")
        else:
            print(f"SKIP {path} :: {old[:52]!r} (not found)")
    with io.open(path, "w", encoding="utf-8") as f:
        f.write(s)

# ─── ۱) pn024 — N14/N15: حذف صفحهٔ کاشی از فهرست نگین‌دار + ۶→۵ ───
fix("tests/pn024-negin-and-engines.test.ts", [
    ('"experts/ExpertsPage.tsx", "customer-mgmt/CustomerMgmtPage.tsx",', '"experts/ExpertsPage.tsx",'),
    ('هر ۶ صفحهٔ کاشیِ نگین‌دار', 'هر ۵ صفحهٔ کاشیِ نگین‌دار'),
    ('(DIR-FF-TILE-003 + DIR-TILES-DELETE-001: تطبیق حذف، مدیریت مشتری جایگزین؛ تنظیمات/تغییرات data-negin ندارند)',
     '(DIR-FF-TILE-003 + DIR-TILES-DELETE-001 + DIR-TILES-PURGE-CUST-001: تطبیق و مدیریت مشتری حذف؛ تنظیمات/تغییرات data-negin ندارند)'),
    ('(DIR-FF-TILE-003 + DIR-TILES-DELETE-001: ۶ صفحه نگین‌دار)', '(DIR-FF-TILE-003 + DIR-TILES-PURGE-CUST-001: ۵ صفحه نگین‌دار)'),
    ('expect(seen.size).toBe(6); // DIR-FF-TILE-003: شش گوهر یکتا (تنظیمات/تغییرات data-negin ندارند)',
     'expect(seen.size).toBe(5); // DIR-TILES-PURGE-CUST-001: پنج گوهر یکتا (تنظیمات/تغییرات data-negin ندارند)'),
])

# ─── ۲) phase9 — ۱۱-۱/۱۱-۲: هشت→هفت کاشی + ترتیب بدون ۳.۵ ───
fix("tests/phase9-wiring-brain-daemon.test.ts", [
    ('test("۱۱-۱ → PN-086 → DIR-FF-TILE-003 → DIR-TILES-DELETE-001: هوم = هشت کاشی ریشه به ترتیب الزامی مالک (فایل‌یابی اول · مدیریت مشتری چهارم)", async () => {',
     'test("۱۱-۱ → PN-086 → DIR-FF-TILE-003 → DIR-TILES-PURGE-CUST-001: هوم = هفت کاشی ریشه به ترتیب الزامی مالک (فایل‌یابی اول)", async () => {'),
    ('''      "فایل یابی", "آگهی", "درخواست", "مدیریت مشتری", "معاملات", "کارشناسان", "تغییرات", "تنظیمات",
    ]); // DIR-FF-TILE-003 (دستور مالک ۱۴۰۵/۰۸/۳۰): فایل‌یابی بازسازی و اول شد؛ مغز ملکا در تنظیمات ادغام و کاشی‌اش حذف شد
    // DIR-CUST-LOG-001 (گزارش نهایی): کاشی هوشمند «مدیریت مشتری» چهارم — عین ترتیب دسترسی سریع مالک
    // DIR-TILES-DELETE-001 (دستور مالک «تغییرات در کاشی‌ها»/گام اول): کاشی «تطبیق» حذف نما شد''',
     '''      "فایل یابی", "آگهی", "درخواست", "معاملات", "کارشناسان", "تغییرات", "تنظیمات",
    ]); // DIR-FF-TILE-003 (دستور مالک ۱۴۰۵/۰۸/۳۰): فایل‌یابی بازسازی و اول شد؛ مغز ملکا در تنظیمات ادغام و کاشی‌اش حذف شد
    // DIR-TILES-PURGE-CUST-001 (گام اول مالک ۱۴۰۵/۱۰/۰۴ — حذف فراکامل): کاشی «مدیریت مشتری» حذف شد
    // DIR-TILES-DELETE-001 (دستور مالک «تغییرات در کاشی‌ها»/گام اول): کاشی «تطبیق» حذف نما شد'''),
    ('test("۱۱-۲ → PN-086 → DIR-FF-TILE-003 → DIR-TILES-DELETE-001: ظرف tenant-dashboards منحل؛ هشت ریشهٔ هوم با ترتیب ثابت", async () => {',
     'test("۱۱-۲ → PN-086 → DIR-FF-TILE-003 → DIR-TILES-PURGE-CUST-001: ظرف tenant-dashboards منحل؛ هفت ریشهٔ هوم با ترتیب ثابت", async () => {'),
    ('''    const roots = tileRegistry.listRoot("OWNER");
    // DIR-CUST-LOG-001: مدیریت مشتری با order 3.5 چهارم است (پس از درخواست، پیش از معاملات)
    expect(roots.map((t) => t.order)).toEqual([1, 2, 3, 3.5, 4, 5, 7, 8]);''',
     '''    const roots = tileRegistry.listRoot("OWNER");
    // DIR-TILES-PURGE-CUST-001: مدیریت مشتری (order 3.5) حذف شد — ترتیب دیگر ۳.۵ ندارد
    expect(roots.map((t) => t.order)).toEqual([1, 2, 3, 4, 5, 7, 8]);'''),
])

# ─── ۳) pn016 — شمار کاشی‌ها ۶→۵ (شش لحن) ───
fix("tests/pn016-users.test.ts", [
    ('test("ماتریس پیش‌فرض: EXPERT شش کاشیِ قابل‌مدیریت با خواندن/نوشتن/خروجی — بدون حذف/همگام", async () => {',
     'test("ماتریس پیش‌فرض: EXPERT پنج کاشیِ قابل‌مدیریت با خواندن/نوشتن/خروجی — بدون حذف/همگام", async () => {'),
    ('expect(expert.length).toBe(6); // DIR-CUST-LOG-001 + DIR-TILES-DELETE-001: شش کاشی (تطبیق حذف شد)',
     'expect(expert.length).toBe(5); // DIR-TILES-PURGE-CUST-001: پنج کاشی (تطبیق و مدیریت مشتری حذف شدند)'),
    ('expect(viewer.length).toBe(6); // DIR-FF-TILE-003 + DIR-CUST-LOG-001 + DIR-TILES-DELETE-001: شش کاشی (تطبیق حذف)',
     'expect(viewer.length).toBe(5); // DIR-FF-TILE-003 + DIR-TILES-PURGE-CUST-001: پنج کاشی (تطبیق و مدیریت مشتری حذف)'),
    ('test("کاربر EXPERT → هر ۶ کاشی (full با بازگشت فایل‌یابی + مدیریت مشتری)؛ بدون رکورد User → همان رفتار قدیمی none", async () => {',
     'test("کاربر EXPERT → هر ۵ کاشی (full با بازگشت فایل‌یابی)؛ بدون رکورد User → همان رفتار قدیمی none", async () => {'),
    ('''    // DIR-FF-TILE-003: فایل‌یابی بازسازی شد و مغز ملکا در تنظیمات ادغام شد —
    // ماتریس پیش‌فرض EXPERT کاشی‌های قابل‌مدیریت را دارد → full (DIR-CUST-LOG-001: + مدیریت مشتری)
    // DIR-TILES-DELETE-001: «تطبیق» حذف شد — ماتریس شش‌تایی شد''',
     '''    // DIR-FF-TILE-003: فایل‌یابی بازسازی شد و مغز ملکا در تنظیمات ادغام شد —
    // ماتریس پیش‌فرض EXPERT کاشی‌های قابل‌مدیریت را دارد → full
    // DIR-TILES-PURGE-CUST-001 (گام اول مالک ۱۴۰۵/۱۰/۰۴): «مدیریت مشتری» حذف شد — ماتریس پنج‌تایی شد'''),
    ('expect(r1.tiles.length).toBe(6); // DIR-FF-TILE-003 + DIR-CUST-LOG-001 + DIR-TILES-DELETE-001: شش کاشی قابل‌مدیریت',
     'expect(r1.tiles.length).toBe(5); // DIR-FF-TILE-003 + DIR-TILES-PURGE-CUST-001: پنج کاشی قابل‌مدیریت'),
    ('expect(perms.length).toBe(6); // VIEWER: همهٔ کاشی‌های قابل‌مدیریت فقط-خواندن (۶ مانده پس از حذف تطبیق)',
     'expect(perms.length).toBe(5); // VIEWER: همهٔ کاشی‌های قابل‌مدیریت فقط-خواندن (۵ مانده پس از حذف تطبیق و مدیریت مشتری)'),
    ('expect(body.registry.length).toBe(6); // DIR-FF-TILE-003 + DIR-CUST-LOG-001 + DIR-TILES-DELETE-001: ۶ کاشی رجیستری مانده',
     'expect(body.registry.length).toBe(5); // DIR-FF-TILE-003 + DIR-TILES-PURGE-CUST-001: ۵ کاشی رجیستری مانده'),
    ('expect(perms.length).toBe(6); // MANAGER: همهٔ کاشی‌های قابل‌مدیریت (۶ مانده پس از حذف تطبیق)',
     'expect(perms.length).toBe(5); // MANAGER: همهٔ کاشی‌های قابل‌مدیریت (۵ مانده پس از حذف تطبیق و مدیریت مشتری)'),
])

# ─── ۴) pn020 — ب-۶: ستون ثبت حذف شد ───
fix("tests/pn020-step1-lists.test.ts", [
    ('test("ب-۶) [DIR-CUST-LOG-002] تاریخ ثبت آخرین ستون داده‌ای + اطلاعات ماقبل آخر؛ ثبت عادی بین قیمت و مناطق؛ بدون یادداشت", () => {',
     'test("ب-۶) [DIR-TILES-PURGE-CUST-001] تاریخ ثبت آخرین ستون داده‌ای + اطلاعات ماقبل آخر؛ ستون «ثبت» حذف فراکامل شد؛ بدون یادداشت", () => {'),
    ('''    // سرستون‌ها (تک-tenant — PN-059): «اطلاعات» آخرین ستون؛ «یادداشت» حذف شد
    // DIR-CUST-LOG-002 (دستور مالک ۱۴۰۵/۰۹/۱۵): «ثبت» = ستون عادی مابین «قیمت» و «مناطق»''',
     '''    // سرستون‌ها (تک-tenant — PN-059): «اطلاعات» آخرین ستون؛ «یادداشت» حذف شد
    // DIR-TILES-PURGE-CUST-001 (گام اول مالک ۱۴۰۵/۱۰/۰۴ — حذف فراکامل بی کم و کاست):
    // ستون «ثبت» به‌طور کامل از فهرست حذف شد — قیمت اکنون مستقیماً پیش از مناطق است.'''),
    ('''      expect(headers).not.toContain("یادداشت");
      expect(headers.indexOf("ثبت")).toBe(headers.indexOf("قیمت") + 1);
      expect(headers.indexOf("مناطق")).toBe(headers.indexOf("ثبت") + 1);''',
     '''      expect(headers).not.toContain("یادداشت");
      expect(headers).not.toContain("ثبت"); // ستون ثبت حذف شد — بی کم و کاست
      expect(headers.indexOf("مناطق")).toBe(headers.indexOf("قیمت") + 1); // مناطق بلافاصله پس از قیمت'''),
])

# ─── ۵) pn021 + pn017 + phase1 — مجوزهای EXPERT ۶→۵ ───
fix("tests/pn021-stealth-experts.test.ts", [
    ('expect(perms.length).toBe(6); // DIR-CUST-LOG-001 + DIR-TILES-DELETE-001: ماتریس EXPERT شش کاشی (تطبیق حذف شد)',
     'expect(perms.length).toBe(5); // DIR-TILES-PURGE-CUST-001: ماتریس EXPERT پنج کاشی (تطبیق و مدیریت مشتری حذف شدند)'),
])
fix("tests/pn017-sections.test.ts", [
    ('expect(perms.length).toBe(6); // EXPERT: شش کاشی — DIR-CUST-LOG-001 + DIR-TILES-DELETE-001 (تطبیق حذف شد)',
     'expect(perms.length).toBe(5); // EXPERT: پنج کاشی — DIR-TILES-PURGE-CUST-001 (تطبیق و مدیریت مشتری حذف شدند)'),
])
fix("tests/phase1-privilege.test.ts", [
    ('expect(body.registry.length).toBeGreaterThan(5);',
     'expect(body.registry.length).toBeGreaterThanOrEqual(5); // DIR-TILES-PURGE-CUST-001: رجیستری پنج‌تایی شد (مدیریت مشتری حذف)'),
])

# ─── ۶) constitution-2.1 — ادعای کانال SSE با کوتیشن دقیق ───
fix("tests/constitution-2.1-sync.test.ts", [
    ('''    // کانال SSE
    expect(read("src/lib/sse/bus.ts")).not.toContain("customer-log-changed");
    expect(read("src/app/api/events/route.ts")).not.toContain("customer-log");
    expect(read("src/hooks/use-live-events.ts")).not.toContain("customer-log-changed");''',
     '''    // کانال SSE — فقط رشتهٔ کدِ کانال حذف است (کامنت تاریخی حکم ممکن است واژه را یاد کند)
    expect(read("src/lib/sse/bus.ts")).not.toContain("customer-log-changed");
    expect(read("src/app/api/events/route.ts")).not.toContain('"customer-log"');
    expect(read("src/hooks/use-live-events.ts")).not.toContain("customer-log-changed");'''),
])

print("ALL TEST FIXES REAPPLIED")
