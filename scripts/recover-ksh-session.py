#!/usr/bin/env python3
"""Recover deleted DepartmentSession row for kalanshahr from SQLite DB / WAL freelist frames."""
import re, sys

results = []
for path in ["/home/z/my-project/db/custom.db", "/home/z/my-project/db/custom.db-wal"]:
    try:
        with open(path, "rb") as f:
            data = f.read()
    except Exception as e:
        print(f"{path}: {e}"); continue
    # Find all occurrences of 'kalanshahr' and inspect surrounding base64 payload
    for m in re.finditer(rb"kalanshahr", data):
        start = max(0, m.start() - 200)
        end = min(len(data), m.end() + 8000)
        ctx = data[start:end]
        # payloadEnc is long base64 (AES: iv+tag+cipher). Look for a base64 run >= 500 chars near the match
        b64s = re.findall(rb"[A-Za-z0-9+/]{500,}={0,2}", ctx)
        for b in b64s:
            results.append((path, m.start(), len(b), b))
    print(f"{path}: size={len(data)}, kalanshahr occurrences={len(re.findall(rb'kalanshahr', data))}")

# dedupe by payload
seen = {}
for path, off, ln, b in results:
    key = b[:64]
    if key not in seen or len(seen[key][3]) < ln:
        seen[key] = (path, off, ln, b)

print(f"\nDistinct candidate payloads: {len(seen)}")
for i, (key, (path, off, ln, b)) in enumerate(seen.items()):
    print(f"--- payload #{i}: from={path} offset={off} len={ln}")
# Save the longest for kalanshahr recovery
if seen:
    best = max(seen.values(), key=lambda x: x[2])
    with open("/tmp/ksh-recovered-payload.b64", "wb") as f:
        f.write(best[3])
    print(f"\nSaved best payload (len={best[2]}) to /tmp/ksh-recovered-payload.b64")
    # show context markers to identify the row layout
    idx = data.find(b"kalanshahr") if False else None
