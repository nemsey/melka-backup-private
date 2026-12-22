#!/usr/bin/env python3
"""اسکن فایل‌های .ts برای رشته‌های نمایشی حاوی نام فارسی دپارتمان‌ها"""
import re, subprocess

DQ = re.compile('"([^"\\n]*[\u0600-\u06FF][^"\\n]*)"')
SQ = re.compile("'([^'\\n]*[\u0600-\u06FF][^'\\n]*)'")
BT = re.compile("`([^`\\n]*[\u0600-\u06FF][^`\\n]*)`")
DEPT_RE = re.compile("ملک تبریز|کلانشهر|رویال.?ملک|آذر.?ملک|ملکتون")

files = subprocess.run(
    ["rg", "-l", "ملک تبریز|کلانشهر|رویال.?ملک|آذر.?ملک|ملکتون",
     "src/", "--glob", "*.ts", "--glob", "!**/*.test.*", "--glob", "!**/*.spec.*"],
    capture_output=True, text=True).stdout.splitlines()

found = []
for f in files:
    lines = open(f, encoding="utf-8").read().split("\n")
    in_block = False
    for i, line in enumerate(lines, 1):
        s = line.strip()
        if in_block:
            if "*/" in s: in_block = False
            continue
        if re.search(r"/\*", s) and "*/" not in s:
            in_block = True; continue
        if s.startswith("//") or s.startswith("*") or s.startswith("/*"):
            continue
        for m in list(DQ.finditer(line)) + list(SQ.finditer(line)) + list(BT.finditer(line)):
            val = m.group(1)
            if DEPT_RE.search(val):
                found.append((f, i, val))
                break

print(f"رشته‌های نمایشی .ts: {len(found)}")
for f, i, v in found[:60]:
    print(f"  {f.replace('src/', '')}:{i} → {v[:120]}")
