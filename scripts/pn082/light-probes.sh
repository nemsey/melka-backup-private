#!/usr/bin/env bash
# PN-082 — پروب‌های سبک: فیلترهای خالی، مسیرهای حذف‌شده، KPI، پروب کاشی‌ها
set -u
TOK=$(cat /tmp/pn082-token.txt)
H="authorization: Bearer $TOK"
OUT=/home/z/my-project/download/PN-082
B=http://127.0.0.1:3000

echo "=== 1) EMPTY/IMPOSSIBLE FILTERS (must be 200 + zero rows + no crash) ==="
for ep in \
  "/api/crm/arm-catalog/listings?meterageFrom=1000&meterageTo=1001" \
  "/api/crm/arm-catalog/listings?priceFrom=999999999999&priceTo=999999999999" \
  "/api/crm/arm-catalog/listings?code=ZZNOEXIST999" \
  "/api/crm/arm-catalog/requests?dateFrom=2031-01-01&dateTo=2031-01-02" \
  "/api/crm/arm-catalog/requests?customerName=%D8%B2%D8%B2%D8%B2-999" \
  "/api/crm/arm-catalog/listings?area=%D9%85%D8%AD%D9%84%D9%87-%D9%86%D8%A7%D9%85%D9%88%D8%AC%D9%88%D8%AF"; do
  R=$(curl -s -m 30 -H "$H" "$B$ep" | python3 -c "
import json,sys
try:
  d=json.load(sys.stdin)
  print('200', 'rows=' + str(len(d.get('rows',[]))), 'total=' + str(d.get('total','?')))
except Exception as e:
  print('PARSE-FAIL', str(e)[:60])" 2>&1)
  echo "  $ep → $R"
done

echo ""
echo "=== 2) DELETED MELKETUN ROUTES (must be 404/403, never 200-with-data) ==="
for ep in /dashboard/melketun /api/melketun/listings /api/v1/melketun/listings /api/melketun/requests /api/v1/melketun /dashboard/malkatoon /api/malkatoon/listings; do
  CODE=$(curl -s -m 15 -o /dev/null -w "%{http_code}" -H "$H" "$B$ep")
  echo "  $ep → HTTP $CODE"
done

echo ""
echo "=== 3) TILE API PROBES (200 OK + JSON) ==="
for ep in /api/v1/divar/connection /api/v1/divar/settings /api/v1/divar/locations /api/crm/arm-catalog/listings?limit=3 /api/crm/arm-catalog/requests?limit=3 /api/v1/customer-log?limit=3 /api/crm/transactions?limit=3 /api/v1/experts /api/v1/matching?limit=3 /api/v1/changes /api/v1/crm/meta /api/v1/runtime/health /api/v1/crm/data-freshness /api/v1/intelligence/status; do
  R=$(curl -s -m 30 -H "$H" -w "|%{http_code}|%{time_total}s" -o /tmp/pn082-probe-body.json "$B$ep")
  CODE=$(echo "$R" | awk -F'|' '{print $2}')
  TT=$(echo "$R" | awk -F'|' '{print $3}')
  TOT=$(python3 -c "
import json
try:
  d=json.load(open('/tmp/pn082-probe-body.json'))
  print(d.get('total', d.get('ok','?')))
except: print('non-json')" 2>/dev/null)
  echo "  $ep → $CODE $TT total=$TOT"
done

echo ""
echo "=== 4) KPI vs COUNT(*) — صفحات سبک ==="
curl -s -m 30 -H "$H" "$B/api/crm/arm-catalog/listings?limit=1" | python3 -c "import json,sys; d=json.load(sys.stdin); print('listings KPI total =', d['total'])"
curl -s -m 30 -H "$H" "$B/api/crm/arm-catalog/requests?limit=1" | python3 -c "import json,sys; d=json.load(sys.stdin); print('requests KPI total =', d['total'])"
