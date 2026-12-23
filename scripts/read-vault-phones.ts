// خواندن شماره موبایل مالک از خزانه‌های دپارتمانی (بدون چاپ توکن‌ها)
import { createHash, createDecipheriv } from "crypto";

function melkTokenSecret(): string | null {
  return process.env.MELK_TOKEN_KEY?.trim() || null;
}
function decryptSecret(b64: string): string | null {
  const secret = melkTokenSecret();
  if (!secret) { console.error("NO_KEY"); return null; }
  try {
    const key = createHash("sha256").update(`arm-token-enc:${secret}`, "utf8").digest();
    const buf = Buffer.from(b64, "base64");
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const d = createDecipheriv("aes-256-gcm", key, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch (e) { console.error("DEC_ERR", (e as Error).message); return null; }
}

async function main() {
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient();
  const rows = await db.departmentSession.findMany();
  for (const r of rows) {
    const plain = r.payloadEnc ? decryptSecret(r.payloadEnc) : null;
    if (!plain) { console.log(r.department, ": DECRYPT_FAIL"); continue; }
    try {
      const p = JSON.parse(plain);
      const phones: string[] = [];
      const scan = (o: unknown, path = "") => {
        if (!o || typeof o !== "object") return;
        for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
          const kp = path ? `${path}.${k}` : k;
          if (typeof v === "string" && /(^|[^0-9])09\d{9}([^0-9]|$)/.test(v)) phones.push(`${kp}=${v.trim().slice(0,30)}`);
          else if (typeof v === "string" && /phone|mobile|number/i.test(kp) && v.trim()) phones.push(`${kp}=${v.trim().slice(0,30)}`);
          else if (v && typeof v === "object") scan(v, kp);
        }
      };
      scan(p);
      console.log(`${r.department} (via=${r.via}): keys=[${Object.keys(p).join(",")}] phones=[${phones.join(" | ")}]`);
    } catch { console.log(r.department, ": NOT_JSON len=", plain.length); }
  }
  await db.$disconnect();
}
main();
