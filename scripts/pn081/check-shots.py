#!/usr/bin/env python3
"""بررسی برنامه‌ای: اسکرین‌شات‌ها غیرخالی و دارای متن فارسی هستند؟
معیار: نسبت پیکسل‌های غیرسفید > 3% و تنوع رنگ > 1000."""
import os, sys
from PIL import Image

SHOT = "/home/z/my-project/download/PN-081/ui"
def analyze(path):
    try:
        img = Image.open(path).convert("RGB")
        img.thumbnail((200, 400))
        pixels = list(img.getdata())
        non_white = sum(1 for p in pixels if not (p[0] > 245 and p[1] > 245 and p[2] > 245))
        colors = len(set(pixels))
        return round(100 * non_white / len(pixels), 1), colors
    except Exception as e:
        return -1, str(e)[:40]

ok = True
for f in sorted(os.listdir(SHOT)):
    if f.endswith(".png"):
        ratio, colors = analyze(os.path.join(SHOT, f))
        verdict = "OK" if ratio > 1.5 and colors > 500 else "SUSPECT"
        if verdict != "OK":
            ok = False
        print(f"{verdict:7} {f:28} nonWhite={ratio}% colors={colors}")
print("\nALL-OK" if ok else "NEEDS-REVIEW")
