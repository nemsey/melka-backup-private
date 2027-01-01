#!/usr/bin/env bash
# run-regression-chunks.sh — اجرای کامل رگرسیون در تکه‌های کوچک
# (هر تکه < ~۶۰ ثانیه تا پاک‌سازی دوره‌ای node_modules وسط اجرا نگیرد؛
#  پس از هر تکه، ensure-deps بازیابی می‌کند — درس زندهٔ ریست‌گارد پلتفرم)
set -u
cd /home/z/my-project
rm -f /tmp/regression-fails.txt /tmp/regression-summary.txt
CHUNK=55
ls tests/*.test.ts | sort > /tmp/all-tests.txt
TOTAL=$(wc -l < /tmp/all-tests.txt)
i=0
while [ $i -lt $TOTAL ]; do
  sed -n "$((i+1)),$((i+CHUNK))p" /tmp/all-tests.txt > /tmp/chunk.txt
  echo "--- chunk files $((i+1))..$((i+$(wc -l < /tmp/chunk.txt))) of $TOTAL ---" >> /tmp/regression-summary.txt
  bash scripts/ensure-deps.sh > /dev/null 2>&1
  NODE_ENV=test DATABASE_URL=file:/home/z/my-project/db/test.db \
    MELK_TOKEN_KEY=test-only-key-not-a-real-secret \
    MELK_API_TIMEOUT_MS=300 GLM_PROBE_TIMEOUT_MS=300 \
    timeout 300 bun test $(cat /tmp/chunk.txt | tr '\n' ' ') 2>&1 \
    | rg "^\(fail\)|^ *[0-9]+ (pass|fail|skip|error)|^Ran [0-9]+ tests" >> /tmp/regression-summary.txt
  i=$((i+CHUNK))
done
rg -c "^\(fail\)" /tmp/regression-summary.txt > /dev/null 2>&1 || true
echo "=== SUMMARY ==="
rg "^ *[0-9]+ (pass|fail|skip|error)" /tmp/regression-summary.txt | awk '{p+=$1==$1?p:0; print}' | rg "pass|fail" | awk '{for(i=1;i<=NF;i++) if($i=="pass"){p+=$(i-1)} else if($i=="fail"){f+=$(i-1)} else if($i=="skip"){s+=$(i-1)} else if($i=="error"){e+=$(i-1)}} END {print "PASS:", p, "FAIL:", f, "SKIP:", s, "ERROR:", e}'
rg "^\(fail\)" /tmp/regression-summary.txt | sed 's/ \[[0-9.]*ms\]//' | sort -u > /tmp/regression-fails.txt
echo "UNIQUE FAILING TESTS: $(sort -u /tmp/regression-fails.txt | wc -l)"
