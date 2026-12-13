#!/usr/bin/env python3
# DIR-MASTER-ECOSYSTEM-ORCHESTRATOR — شاهد API اولاً (از دیتابیس ملکا)
# فهرست آگهی (M1) و فهرست درخواست (M2) با فیلتر دپارتمان: موبایل کارشناس زیر نام او.
# خروجی: download/DIR-MASTER-ECOSYSTEM-ORCHESTRATOR-001/api-witness.json
import json, time, urllib.request, pathlib

BASE = "http://localhost:3000"
OUT = pathlib.Path("/home/z/my-project/download/DIR-MASTER-ECOSYSTEM-ORCHESTRATOR-001")
OUT.mkdir(parents=True, exist_ok=True)

MC = [l.strip().split("=", 1)[1].strip() for l in open("/home/z/my-project/.env.local") if l.startswith("MASTER_ACCESS_CODE=")][0]

def post(path, body):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())

def get(path, token):
    req = urllib.request.Request(BASE + path, headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req, timeout=150) as r:
        return json.loads(r.read())

tok = post("/api/auth/master-login", {"masterCode": MC})["token"]
report = {"ranAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "directive": "اولاً — موبایل کارشناسان دپارتمان‌ها زیر نام از دیتابیس ملکا"}

for dept in ("kalanshahr", "royalmelk", "azarmelk"):
    d = get(f"/api/crm/arm-catalog/listings?department={dept}&limit=300", tok)
    rows = d.get("rows", [])
    with_mobile = [r for r in rows if r.get("realtorName") and r.get("realtorMobile")]
    samples = [{"expert": r["realtorName"], "mobile": r["realtorMobile"]} for r in with_mobile[:4]]
    report.setdefault("m1", []).append({
        "department": dept,
        "rows": d.get("rowsTotal"),
        "rowsWithExpertMobile": len(with_mobile),
        "sample": samples,
    })

for dept in ("kalanshahr", "royalmelk", "azarmelk"):
    d = get(f"/api/crm/arm-catalog/requests?department={dept}&limit=300", tok)
    rows = d.get("rows", [])
    with_mobile = [r for r in rows if r.get("actorName") and r.get("actorMobile")]
    samples = [{"expert": r["actorName"], "mobile": r["actorMobile"]} for r in with_mobile[:4]]
    report.setdefault("m2", []).append({
        "department": dept,
        "rows": d.get("rowsTotal"),
        "rowsWithExpertMobile": len(with_mobile),
        "sample": samples,
    })

(OUT / "api-witness.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(report, ensure_ascii=False, indent=1))
