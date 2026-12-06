#!/usr/bin/env python3
"""PN-082 — پروفایل لایه دیتابیس: تفکیک هزینهٔ کوئری vs سریالایز"""
import sqlite3, json, time, os

DB = "/home/z/my-project/db/custom.db"
conn = sqlite3.connect(DB)
cur = conn.cursor()

# Fields selected by property repo listArmCatalog (subset of columns)
prop_cols = "id,propertyCode,title,status,ownerName,rawOwnerName,ownerMobile,price,pricePerMeter,tradeTypeName,propertyTypeName,meterage,rooms,floor,buildYear,address,areaName,lineName,extractedAt,createdAt,updatedAt,isRental,depositPrice,rentPrice,viewCount,imageCount,addedToDivar,addedToInsta,isReposted,isTarget,armBranchTitle,stateName,cityName,publicUrl,statusDate,ownerNote"

t0 = time.time()
rows = cur.execute(f"SELECT {prop_cols} FROM PropertyRecord WHERE tenantId='melk-tabriz' ORDER BY createdAt DESC, id ASC LIMIT 40000").fetchall()
t_query = time.time() - t0
print(f"PropertyRecord query: {len(rows)} rows in {t_query*1000:.0f} ms")

t0 = time.time()
cols = [d[0] for d in cur.description]
payload = [dict(zip(cols, r)) for r in rows]
t_map = time.time() - t0
print(f"row mapping (python dict): {t_map*1000:.0f} ms")

t0 = time.time()
s = json.dumps({"ok": True, "rows": payload, "total": len(rows)}, ensure_ascii=False)
t_ser = time.time() - t0
print(f"JSON serialize: {t_ser*1000:.0f} ms → {len(s)/1e6:.1f} MB")

# RequestRecord — the fields the repo maps to output
req_cols = "id,source,customerName,customerMobile,countryName,stateName,cityName,areaNamesJson,lineNamesJson,tradeTypeName,buildingTypeName,propertyTypeName,priceFrom,priceTo,urgent,luxury,changeable,actorName,actorCode,title,createdAt,updatedAt,status,armRegisteredAt,userPaymentMethodName,userSeriousityName,sanadNames,constructTypeNames,sideNames,occasion,deposit,confirmSms,notifyMe,changeWithNames,armBranchTitle,platform,spaceFrom,spaceTo,roomsFrom,roomsTo,floorFrom,floorTo,buildYearFrom,buildYearTo,realtorDescription,customerDescription,ownerNote"

t0 = time.time()
rrows = cur.execute(f"SELECT {req_cols} FROM RequestRecord LIMIT 40000").fetchall()
t_query2 = time.time() - t0
print(f"RequestRecord query: {len(rrows)} rows in {t_query2*1000:.0f} ms")

t0 = time.time()
rcols = [d[0] for d in cur.description]
rpayload = [dict(zip(rcols, r)) for r in rrows]
t_map2 = time.time() - t0
print(f"request row mapping: {t_map2*1000:.0f} ms")

t0 = time.time()
s2 = json.dumps({"ok": True, "rows": rpayload, "total": len(rpayload)}, ensure_ascii=False)
t_ser2 = time.time() - t0
print(f"request JSON serialize: {t_ser2*1000:.0f} ms → {len(s2)/1e6:.1f} MB")

# JSON.parse cost of lineNamesJson across all rows (server does this per row!)
t0 = time.time()
total_ln = 0
for r in rrows:
    i = rcols.index("lineNamesJson")
    v = r[i]
    if v:
        arr = json.loads(v)
        total_ln += len(arr)
t_parse = time.time() - t0
print(f"lineNamesJson JSON.parse (26.5k rows): {t_parse*1000:.0f} ms → total lines {total_ln}")
conn.close()
