#!/usr/bin/env bun
/** یادداشت‌های نوع USER در KSH/RLM — آیا حاوی تماس مالک/مشتری هستند؟ */
import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";

for (const key of ["kalanshahr", "royalmelk"] as const) {
  const dept = getJahatDepartment(key)!;
  await refreshVaultSessionTokens(db, key).catch(() => null);
  const sess = await readMotherSession(db, key);
  const H: Record<string, string> = { Accept: "application/json", Authorization: `Bearer ${sess?.token ?? ""}` };
  console.log(`\n═══════ ${key} — all notes ═══════`);
  const all: Array<Record<string, unknown>> = [];
  for (let p = 1; p <= 8; p++) {
    const r = await fetch(`${dept.apiBase}/api/v1/note/getList?page=${p}&limit=50`, { headers: H, cache: "no-store" }).then((x) => x.json() as any).catch(() => null);
    const rows = r?.data ?? [];
    if (!rows.length) break;
    all.push(...rows);
    await new Promise((s) => setTimeout(s, 400));
  }
  console.log(`total notes fetched: ${all.length}`);
  const byType: Record<string, number> = {};
  for (const n of all) byType[String(n.entityType ?? "?")] = (byType[String(n.entityType ?? "?")] ?? 0) + 1;
  console.log("by entityType:", JSON.stringify(byType));
  for (const n of all) {
    const t = String(n.entityType ?? "");
    const desc = String(n.description ?? "");
    const hasPhone = /09\d{9}/.test(desc);
    const u = n.user as Record<string, unknown> | undefined;
    console.log(`  [${t}${hasPhone ? "·PHONE" : ""}] entity=${String(n.entityId ?? "").slice(0, 8)} by=${u?.firstName ?? ""} ${u?.lastName ?? ""}: ${desc.slice(0, 110).replace(/\n/g, " ")}`);
  }
}
await db.$disconnect();
