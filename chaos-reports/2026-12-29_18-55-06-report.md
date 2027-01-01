# آزمون تخریبی ماهانهٔ موتور بقای پیگیری مشتریان — 2026-12-29_18-55-06

- **نتیجه:** سبز — مقاومت در برابر ریست سالم است
- **منبع (فقط خواندنی):** `/home/z/my-project/db/custom.db` (842MB · 32,464 درخواست)
- **کپی آزمون:** `db/chaos-copy-2026-12-29_18-55-06.db` + دو ژورنال کپی (12 خط میراث)
- **سناریو:** کاشت از درخواست‌های واقعی → ★ حذف کامل هر دو جدول → بازپخش خوددرمان (همان شناسه‌ها) → ایدمپوتنسی → زنجیرهٔ جعلی (فقط پیشوند سالم)
- **مدت:** 0 ثانیه

## خروجی خام bun test
```
bun test v1.3.14 (0d9b296a)
{"ts":"2026-12-29T18:55:11.227Z","level":"info","category":"system","operation":"customer-follow-replay","status":"ok","requestId":"f33748e4-75be-4f57-8045-e2250c551436","traceId":"f33748e4-75be-4f57-8045-e2250c551436","userId":null,"tenantId":"melk-tabriz","agentId":null,"tileId":null,"duration":null,"errorCode":null,"detail":{"note":"بازپخش ژورنال بقای پیگیری مشتریان — ردیف‌های غایب در DB بازگردانده شدند","casesReplayed":10,"actionsReplayed":13,"linesRead":48,"chainOk":true}}

```
