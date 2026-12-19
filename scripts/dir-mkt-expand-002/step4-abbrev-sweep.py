#!/usr/bin/env python3
"""
DIR-MKT-EXPAND-002 · گام چهارم — جایگزینی فراژرف نام‌های فارسی دپارتمان‌ها با اختصارات:
  ملک تبریز → MTB · کلانشهر → KSH · رویال(‌)ملک → RLM · آذر(‌ )ملک → AZM · ملکتون → MKT
فقط رشته‌های نمایشی (غیر کامنت) در فایل‌های tsx — عین دستور مالک:
«هر کجای اپلیکیشن نام ملک تبریز آمده بود آنرا با MTB جایگزین کن».
نام شهر تبریز و پلتفرم جهات دست‌نخورده می‌مانند (دپارتمان نیستند).
"""
import re, subprocess, sys

ROOT = "/home/z/my-project"
# نام دپارتمان‌ها با پوشش نیم‌فاصله/فاصله
PATTERNS = [
    (re.compile(r"ملک[\s\u200c]*تبریز"), "MTB"),
    (re.compile(r"کلانشهر"), "KSH"),
    (re.compile(r"رویال[\s\u200c]*ملک"), "RLM"),
    (re.compile(r"آذر[\s\u200c]*ملک"), "AZM"),
    (re.compile(r"ملکتون"), "MKT"),
]

def is_comment(stripped: str) -> bool:
    return (stripped.startswith("//") or stripped.startswith("*") or
            stripped.startswith("/*") or stripped.startswith("<!--") or
            stripped.startswith("{/*"))

files = subprocess.run(
    ["rg", "-l", "ملک تبریز|کلانشهر|رویال.?ملک|آذر.?ملک|ملکتون",
     "src/", "--glob", "*.tsx", "--glob", "!**/*.test.*", "--glob", "!**/*.spec.*"],
    capture_output=True, text=True, cwd=ROOT).stdout.splitlines()

changed_files, total_repl = [], 0
for f in files:
    path = f"{ROOT}/{f}"
    lines = open(path, encoding="utf-8").read().split("\n")
    file_repl = 0
    in_block_comment = False
    out = []
    for line in lines:
        stripped = line.strip()
        # بلوک کامنت tsx {/* ... */} و js /* ... */ — ردیابی ساده
        if in_block_comment:
            out.append(line)
            if "*/" in stripped and not stripped.endswith("*/"):
                in_block_comment = False
            elif stripped.endswith("*/"):
                in_block_comment = False
            continue
        if re.search(r"/\*(!?|\{?)", stripped) and "*/" not in stripped:
            in_block_comment = True
            out.append(line)
            continue
        if is_comment(stripped):
            out.append(line)
            continue
        new = line
        for pat, rep in PATTERNS:
            new, n = pat.subn(rep, new)
            file_repl += n
        out.append(new)
    if file_repl > 0:
        open(path, "w", encoding="utf-8").write("\n".join(out))
        changed_files.append((f, file_repl))
        total_repl += file_repl

print(f"فایل‌های تغییرکرده: {len(changed_files)} · جایگزینی‌ها: {total_repl}")
for f, n in sorted(changed_files, key=lambda x: -x[1]):
    print(f"  {n:3d}× {f}")
