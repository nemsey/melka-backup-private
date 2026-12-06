#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PN-083 — Initial JS Payload واقعی: اسکریپت‌های HTML زندهٔ سرور را می‌خواند و
حجم واقعی چانک‌های اولیهٔ دانلودی را از .next/static جمع می‌زند + شکار کد مردهٔ ملکتون.
خروجی: download/PN-083/bundle-baseline-<phase>.json
"""
import json
import os
import re
import sys
import urllib.request

BASE = "http://127.0.0.1:3000"
NEXT = "/home/z/my-project/.next"


def fetch(path):
    req = urllib.request.Request(BASE + path, headers={"user-agent": "pn083-bundle-probe"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace"), r.headers


def static_size(url):
    # /_next/static/chunks/xxx.js → .next/static/chunks/xxx.js
    rel = url.replace("/_next/", "", 1)
    p = os.path.join(NEXT, rel)
    try:
        return os.path.getsize(p)
    except OSError:
        return None


def route_payload(html):
    srcs = re.findall(r'<script[^>]+src="([^"]+\.js[^"]*)"', html)
    # preload hints هم بادقت شمرده شوند (modulepreload) — همان اسکریپت‌ها بار می‌شوند
    preload = re.findall(r'<link[^>]+rel="modulepreload"[^>]+href="([^"]+\.js[^"]*)"', html)
    all_refs = sorted(set(srcs + preload))
    total = 0
    files = []
    for u in all_refs:
        sz = static_size(u)
        if sz is not None:
            total += sz
            files.append({"file": u, "bytes": sz})
        else:
            files.append({"file": u, "bytes": None, "note": "not-on-disk (dev-injected?)"})
    return {"initialJsBytes": total, "initialJsKB": round(total / 1024, 1),
            "scriptCount": len(files), "files": files}


def hunt_dead_code():
    needles = {
        "melketun-crm-public": b"melketun-crm-public",
        "melketun-persian": "کاشی ملکتون".encode(),
        "malkatoon": b"malkatoon",
    }
    hits = {k: [] for k in needles}
    static_dir = os.path.join(NEXT, "static")
    n_chunks = 0
    total_bytes = 0
    for root, _dirs, files in os.walk(static_dir):
        for f in files:
            if not f.endswith(".js"):
                continue
            n_chunks += 1
            p = os.path.join(root, f)
            total_bytes += os.path.getsize(p)
            with open(p, "rb") as fh:
                data = fh.read()
            for k, n in needles.items():
                if n in data:
                    hits[k].append(os.path.relpath(p, NEXT))
    return {"chunkCount": n_chunks, "totalStaticJsBytes": total_bytes,
            "deadCodeHits": {k: sorted(set(v)) for k, v in hits.items() if v}}


def main():
    phase = sys.argv[1] if len(sys.argv) > 1 else "before"
    out = {"phase": phase, "routes": {}}
    for route in ["/", "/dashboard"]:
        try:
            html, headers = fetch(route)
            out["routes"][route] = route_payload(html)
            out["routes"][route]["htmlBytes"] = len(html.encode())
        except Exception as e:
            out["routes"][route] = {"error": str(e)}
    out["deadCodeHunt"] = hunt_dead_code()
    # top chunks برای زمینه
    sizes = []
    static_dir = os.path.join(NEXT, "static")
    for root, _d, files in os.walk(static_dir):
        for f in files:
            if f.endswith(".js"):
                p = os.path.join(root, f)
                sizes.append((os.path.relpath(p, NEXT), os.path.getsize(p)))
    out["topChunks"] = [{"file": k, "bytes": v} for k, v in sorted(sizes, key=lambda kv: -kv[1])[:12]]

    dest = f"/home/z/my-project/download/PN-083/bundle-baseline-{phase}.json"
    with open(dest, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    for r, info in out["routes"].items():
        if "initialJsBytes" in info:
            print(f"{r}: initial JS = {info['initialJsBytes']} bytes ({info['initialJsKB']} KB) در {info['scriptCount']} اسکریپت · HTML {info['htmlBytes']}B")
        else:
            print(f"{r}: ERROR {info.get('error')}")
    print("deadCodeHunt:", {k: len(v) for k, v in out["deadCodeHunt"]["deadCodeHits"].items()} or "clean",
          "· total chunks:", out["deadCodeHunt"]["chunkCount"])
    print("top3:", [(t["file"], t["bytes"]) for t in out["topChunks"][:3]])
    print("→", dest)


if __name__ == "__main__":
    main()
