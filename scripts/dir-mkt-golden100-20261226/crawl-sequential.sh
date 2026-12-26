#!/bin/bash
# کراولر ترتیبی — تنها یک نمونه؛ تا تکمیل کامل (چرخهٔ ازدواج‌ناپذیر با گارد pid)
cd /home/z/my-project
for i in $(seq 1 200); do
  bun run scripts/dir-mkt-golden100-20261226/crawl-site-adverts.ts >> scripts/dir-mkt-golden100-20261226/out/crawl-seq.log 2>&1
  if grep -q '"complete":true' scripts/dir-mkt-golden100-20261226/out/adverts-crawl.ckpt.json 2>/dev/null; then
    echo "[seq] کامل شد دور $i" >> scripts/dir-mkt-golden100-20261226/out/crawl-seq.log
    break
  fi
  sleep 15
done
