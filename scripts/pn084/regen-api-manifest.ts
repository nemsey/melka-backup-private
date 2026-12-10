#!/usr/bin/env bun
/** PN-084 — بازتولید مانیفست api-versioning.json عین قالب رسمی (aliasOf + v1) با واقعیت دیسک
 *  حذف owner-discovery (گام اول) + افزودن credentials/owner-extraction (PN-084) */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const API_DIR = "src/app/api";

function collectRoutes(dir: string, prefix: string[] = []): string[][] {
  const out: string[][] = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (entry === "v1") continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...collectRoutes(full, [...prefix, entry]));
    } else if (entry === "route.ts") {
      out.push(prefix);
    }
  }
  return out;
}

const originalRoutes = collectRoutes(API_DIR).sort((a, b) => a.join("/").localeCompare(b.join("/")));
const routes = originalRoutes.map((seg) => ({
  aliasOf: `/api/${seg.join("/")}`,
  v1: `/api/v1/${seg.join("/")}`,
}));
const manifest = {
  schema: "melka-pn012-api-versioning",
  generatedAt: new Date().toISOString(),
  policy: "v1 = مسیر نسخه‌دار (re-export سبک) · مسیر قدیمی = alias زنده · صفر تغییر رفتار",
  note: "بازتولید پس از حذف فراکامل DIR-OWNER-MOBILE-001 (owner-discovery) و افزودن PN-084 (credentials · owner-extraction)",
  totalRoutes: routes.length,
  created: 1,
  routes,
};
writeFileSync("download/pn012/api-versioning.json", JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log("manifest regenerated (قالب رسمی aliasOf+v1) — totalRoutes:", routes.length);
console.log("owner-discovery gone:", !routes.some((r) => r.aliasOf.includes("owner-discovery")), "| owner-extraction:", routes.some((r) => r.aliasOf.includes("owner-extraction")), "| credentials:", routes.some((r) => r.aliasOf.includes("credentials")));
