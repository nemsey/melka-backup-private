#!/usr/bin/env bun
/** آیا note/findBy املاک v2 حاوی اطلاعات مالک است؟ — نمونهٔ فراژرف RLM/KSH */
import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";

for (const key of ["royalmelk", "kalanshahr"] as const) {
  const dept = getJahatDepartment(key)!;
  await refreshVaultSessionTokens(db, key).catch(() => null);
  const sess = await readMotherSession(db, key);
  const H: Record<string, string> = { Accept: "application/json", Authorization: `Bearer ${sess?.token ?? ""}` };
  console.log(`\n═══════ ${key} ═══════`);
  const rows: Array<Record<string, unknown>> = [];
  const first = await fetch(`${dept.apiBase}/api/v1/estate/getList?page=1&limit=100`, { headers: H, cache: "no-store" }).then((r) => r.json() as any).catch(() => null);
  const meta = first?.meta ?? {};
  rows.push(...(first?.data ?? []));
  const totalPages = Math.min(meta.totalPages ?? 1, 12);
  for (let p = 2; p <= totalPages; p++) {
    const r = await fetch(`${dept.apiBase}/api/v1/estate/getList?page=${p}&limit=100`, { headers: H, cache: "no-store" }).then((x) => x.json() as any).catch(() => null);
    rows.push(...(r?.data ?? []));
    await new Promise((s) => setTimeout(s, 400));
  }
  console.log(`fetched=${rows.length} (meta.total=${meta.total})`);
  let withNote = 0, withFindBy = 0, withMobile = 0;
  const noteSamples: string[] = [];
  for (const r of rows) {
    const note = typeof r.note === "string" ? r.note.trim() : "";
    const findBy = typeof r.findBy === "string" ? r.findBy.trim() : "";
    if (note) { withNote++; if (noteSamples.length < 12) noteSamples.push(`[${r.estateCode}] ${note.slice(0, 140)}`); }
    if (findBy) withFindBy++;
    if (/09\d{9}/.test(note + " " + findBy)) withMobile++;
  }
  console.log(`note=${withNote} · findBy=${withFindBy} · شامل موبایل=${withMobile}`);
  for (const s of noteSamples) console.log("  ", s);
}
await db.$disconnect();
