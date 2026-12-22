// DIR-HYPER-RESILIENCE-002 — اجرای یک‌بارهٔ جاروب انقضای تصمیم‌ها (رفتار طبیعی decision-shadow)
// صفر حذف — فقط status: active → expired (عین expireSweep خود سرویس)
import { applyPlatformEnvFallbacks } from "@/lib/platform-env";
applyPlatformEnvFallbacks();
const { db } = await import("@/lib/db");
const { expireSweep } = await import("@/lib/services/decision-service");
const out = await expireSweep(new Date());
console.log(JSON.stringify({ ok: true, expiredNow: out.expiredNow }));
await db.$disconnect?.();
process.exit(0);
