#!/usr/bin/env bun
/** فاز ۱ · تست سبک‌های هدر احراز روی اندپوینت‌های 403 — کلید: پنل با سبک خودش صدا می‌زند */
import { Database } from "bun:sqlite";
import { createDecipheriv, createHash } from "node:crypto";

function tok(dept: string): { token: string; cookies: any[]; ls: Record<string, string> } {
  const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
  const row = db.query("SELECT payloadEnc FROM DepartmentSession WHERE department = ?").get(dept) as any;
  db.close();
  const key = createHash("sha256").update("arm-token-enc:" + process.env.MELK_TOKEN_KEY).digest();
  const buf = Buffer.from(row.payloadEnc, "base64");
  const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const TARGETS: Array<[string, string]> = [
  ["GET", "/api/v1/user/owner/getList?page=1&limit=5"],
  ["GET", "/api/v1/user/owner/get"],
  ["GET", "/api/v1/user/management/getUsersList?page=1&limit=5"],
  ["GET", "/api/v1/user/management/getUserById"],
  ["GET", "/api/v1/user/management/responsibleAdvisors"],
  ["GET", "/api/v1/estate/get?id=fb8ee35e-55f6-4a31-a955-8e56e1936f9d"],
  ["GET", "/api/v1/clientEstateRequest/admin/getList?page=1&limit=5"],
];

const STYLES = ["n-header", "raw-auth", "cookie", "both"] as const;

async function probeStyle(base: string, method: string, path: string, style: string, material: any) {
  const headers: Record<string, string> = { Accept: "application/json" };
  const t = material.token as string;
  if (style === "n-header") headers["n"] = t;
  if (style === "raw-auth") headers["authorization"] = t;
  if (style === "cookie") {
    const ck = (material.cookies ?? []).map((c: any) => `${c.name}=${c.value}`).join("; ");
    headers["Cookie"] = ck || `accessToken=${t}`;
  }
  if (style === "both") { headers["Authorization"] = `Bearer ${t}`; headers["n"] = t; }
  const res = await fetch(base + path, { method, headers, cache: "no-store" }).catch(() => null);
  if (!res) return "ERR";
  let info = "";
  if (res.status === 200) {
    const body = (await res.json().catch(() => null)) as any;
    const data = body?.data ?? body;
    if (Array.isArray(data)) info = ` rows=${data.length}` + (data.length ? ` keys=${Object.keys(data[0]).slice(0, 8).join(",")}` : " (empty)");
    else if (data && typeof data === "object") info = ` obj keys=${Object.keys(data).slice(0, 8).join(",")}`;
  }
  return `${res.status}${info}`;
}

for (const dept of ["kalanshahr", "royalmelk"]) {
  const base = dept === "kalanshahr" ? "https://api.kalanshahr.com" : "https://api.royalmelk.com";
  const material = tok(dept);
  console.log(`\n═══ ${dept} — سبک‌های هدر روی اندپوینت‌های نقش‌محدود ═══`);
  for (const [m, p] of TARGETS) {
    const line: string[] = [];
    for (const style of STYLES) {
      const r = await probeStyle(base, m, p, style, material);
      line.push(`${style}=${r}`);
      await sleep(3000);
    }
    console.log(`  ${p.split("?")[0]} → ${line.join(" · ")}`.slice(0, 220));
  }
}
