#!/usr/bin/env bun
/** DIR-KSH-RLM-MASTER-001 — داشبورد پنل با کوکی توکن خزانه: کدام چانک‌ها و کدام APIها؟ */
import { PrismaClient } from "@prisma/client";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";
const db = new PrismaClient();
async function main() {
  const chain = await refreshVaultSessionTokens(db, "kalanshahr").catch(() => null);
  if (!chain?.accessToken) { console.log("❌ توکن نیست"); return; }
  const res = await fetch("https://panel.kalanshahr.com/dashboard", {
    redirect: "manual",
    headers: { Cookie: `accessToken=${chain.accessToken}; refreshToken=${chain.refreshToken}` },
  });
  console.log("status:", res.status, "location:", res.headers.get("location") ?? "—");
  const html = await res.text();
  const chunks = [...new Set((html.match(/chunks\/[a-zA-Z0-9/._-]+\.js/g) ?? []))];
  console.log("chunks:", chunks.slice(0, 20).join(" "));
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
