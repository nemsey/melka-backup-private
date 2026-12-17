#!/usr/bin/env python3
"""
گام چهارم (تکمیلی) — جایگزینی نام‌های فارسی دپارتمان‌ها داخل رشته‌های نقل‌قولی
فایل‌های .ts (فقط داخل "..." '...' `...` — کامنت و شناسه‌ها دست‌نخورده).
"""
import re, subprocess

DQ = re.compile('"([^"\\n]*[\u0600-\u06FF][^"\\n]*)"')
SQ = re.compile("'([^'\\n]*[\u0600-\u06FF][^'\\n]*)'")
BT = re.compile("`([^`\\n]*[\u0600-\u06FF][^`\\n]*)`")
PATTERNS = [
    (re.compile("ملک تبریز"), "MTB"),
    (re.compile("کلانشهر"), "KSH"),
    (re.compile("رویال.?ملک"), "RLM"),
    (re.compile("آذر.?ملک"), "AZM"),
    (re.compile("ملکتون"), "MKT"),
]

files = subprocess.run(
    ["rg", "-l", "ملک تبریز|کلانشهر|رویال.?ملک|آذر.?ملک|ملکتون",
     "src/", "--glob", "*.ts", "--glob", "!**/*.test.*", "--glob", "!**/*.spec.*"],
    capture_output=True, text=True).stdout.splitlines()

changed, total = [], 0
for f in files:
    path = f"/home/z/my-project/{f}"
    src = open(path, encoding="utf-8").read()
    lines = src.split("\n")
    in_block = False
    file_n = 0
    for idx, line in enumerate(lines):
        s = line.strip()
        if in_block:
            if "*/" in s: in_block = False
            continue
        if re.search(r"/\*", s) and "*/" not in s:
            in_block = True; continue
        if s.startswith("//") or s.startswith("*") or s.startswith("/*"):
            continue
        new = line
        # جایگزینی فقط داخل هر رشتهٔ نقل‌قولی جداگانه
        def fix(m):
            global file_n
            q = m.group(0)[0]
            body = m.group(1)
            for pat, rep in PATTERNS:
                body = pat.sub(rep, body)
            return q + body + q
        new = DQ.sub(fix, new)
        new = SQ.sub(fix, new)
        new = BT.sub(fix, new)
        if new != line:
            file_n += len(re.findall("MTB|KSH|RLM|AZM|MKT", "".join(PATTERNS and [p.pattern for p in [re.compile('x')]] ))) if False else 0
            lines[idx] = new
    out = "\n".join(lines)
    if out != src:
        # شمارش واقعی جایگزینی‌ها
        n = 0
        for pat, _ in PATTERNS:
            before = len(pat.findall(src))
            after = len(pat.findall(out))
            n += before - after
        open(path, "w", encoding="utf-8").write(out)
        changed.append((f, n))
        total += n

print(f"فایل‌ها: {len(changed)} · نام‌های فارسی جایگزین‌شده در رشته‌ها: {total}")
for f, n in sorted(changed, key=lambda x: -x[1])[:40]:
    print(f"  {n:3d}× {f.replace('src/', '')}")
