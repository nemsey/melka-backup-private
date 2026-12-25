#!/usr/bin/env bun
/**
 * DIR-KSH-RLM-AZM-MIRROR-001 · فاز ۰ (P0 · گیت شروع) — راستی‌آزمایی مبنا و آزادسازی بستر
 * ----------------------------------------------------------------------------
 * اقدامات (طبق بخش ۲ فرمان):
 *   ۱) تأیید خزانهٔ سه دپارتمان (KSH/RLM/AZM): توکن، نقش decode‌شده، accessPerms، انقضا
 *   ۲) بکاپ گرم db/custom.db (پیش از هر تغییر داده‌ای)
 *   ۳) تأیید رلهٔ Termux (lastSeenAt < ۲ دقیقه)
 *   ۴) بازبینی خروجی DIR-DEEP-DISCOVERY-001 برای KSH/RLM (یافته‌های قابل استفاده)
 *   ۵) تأیید پرچم چارتر روی KSH/RLM (+ AZM برای تست C)
 * شاهد: download/DIR-KSH-RLM-AZM-MIRROR-001/phase0-status.json + AuditLog
 */
import { Database } from "bun:sqlite";
import { createDecipheriv, createHash } from "crypto";
import { mkdirSync, existsSync, statSync } from "fs";
import { randomUUID } from "crypto";

const REPO = "/home/z/my-project";
const OUT_DIR = `${REPO}/download/DIR-KSH-RLM-AZM-MIRROR-001`;
const NOW = Date.now();
mkdirSync(OUT_DIR, { recursive: true });

const out: Record<string, unknown> = {
  directive: "DIR-KSH-RLM-AZM-MIRROR-001",
  phase: "0 — گیت شروع",
  at: new Date(NOW).toISOString(),
};

// ─── ۱) خزانه — decode کامل claims (بدون چاپ راز) ───
const db = new Database(`${REPO}/db/custom.db`, { readonly: true });
type SessionRow = { department: string; via: string; obtainedAt: number; expiresAt: number; payloadEnc: string };
const rows = db.query("SELECT department, via, obtainedAt, expiresAt, payloadEnc FROM DepartmentSession").all() as SessionRow[];

function tryDecrypt(payloadEnc: string): any | null {
  for (const keyEnv of [process.env.MELK_TOKEN_KEY, process.env.MELK_TOKEN_KEY_LOCAL].filter(Boolean) as string[]) {
    try {
      const key = createHash("sha256").update(`arm-token-enc:${keyEnv}`).digest();
      const buf = Buffer.from(payloadEnc, "base64");
      const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
      d.setAuthTag(buf.subarray(12, 28));
      return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
    } catch { /* next */ }
  }
  return null;
}
function safeClaims(jwt: string): Record<string, unknown> | null {
  const parts = jwt.split(".");
  if (parts.length !== 3) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64").toString("utf8"));
    const SAFE = ["exp", "iat", "nbf", "iss", "aud", "userId", "id", "role", "roles", "accessPerms", "permissions", "phoneNumber", "mobileNumber", "agencyId", "tenantId", "type", "scope", "tokenType", "platform"];
    const safe: Record<string, unknown> = {};
    for (const k of SAFE) if (claims[k] !== undefined) safe[k] = claims[k];
    return safe;
  } catch { return null; }
}

const vaultStatus: Record<string, any> = {};
for (const dept of ["kalanshahr", "royalmelk", "azarmelk"]) {
  const r = rows.find((x) => x.department === dept);
  if (!r) { vaultStatus[dept] = { present: false }; continue; }
  const dec = tryDecrypt(r.payloadEnc);
  const tok = dec?.token ?? null;
  const claims = tok ? safeClaims(String(tok)) : null;
  vaultStatus[dept] = {
    present: true,
    via: r.via,
    obtainedAt: new Date(r.obtainedAt).toISOString(),
    refreshTokenUntil: new Date(r.expiresAt).toISOString(),
    accessTokenExp: claims?.exp ? new Date((claims.exp as number) * 1000).toISOString() : null,
    accessTokenAlive: claims?.exp ? (claims.exp as number) * 1000 > NOW : null,
    claims,
    cookies: (dec?.cookies ?? []).map((c: any) => `${c.name}@${c.domain}`),
  };
}
out.vault = vaultStatus;

// ─── ۲) بکاپ گرم (پیش از هر تغییر داده‌ای) ───
const BACKUP_DIR = `${REPO}/backups`;
mkdirSync(BACKUP_DIR, { recursive: true });
const backupPath = `${BACKUP_DIR}/backup-mirror-001-phase0-${new Date().toISOString().replace(/[:.]/g, "-")}.db`;
const hot = new Database(`${REPO}/db/custom.db`);
hot.exec(`VACUUM INTO '${backupPath}'`);
hot.close();
const dbSize = statSync(backupPath).size;
out.hotBackup = { path: backupPath, bytes: dbSize, ok: dbSize > 1_000_000 };

// ─── ۳) رلهٔ Termux — lastSeenAt < ۲ دقیقه ───
const relays = (db.query("SELECT deviceId, label, lastSeenAt, lastRoundtripMs, revokedAt FROM RelayDevice ORDER BY lastSeenAt DESC LIMIT 10").all() as any[])
  .map((r) => ({
    deviceId: String(r.deviceId).slice(0, 12) + "…",
    label: r.label,
    lastSeenAt: new Date(r.lastSeenAt).toISOString(),
    seenAgoSec: Math.round((NOW - r.lastSeenAt) / 1000),
    fresh2min: NOW - r.lastSeenAt < 120_000,
    roundtripMs: r.lastRoundtripMs,
    revoked: Boolean(r.revokedAt),
  }));
out.relay = { devices: relays, anyFresh2min: relays.some((r) => r.fresh2min && !r.revoked) };

// ─── ۴) بازبینی DIR-DEEP-DISCOVERY-001 (KSH/RLM) ───
const review: Record<string, any> = {};
for (const [k, file] of [["KSH", "KSH-discovery-report.json"], ["RLM", "RLM-discovery-report.json"]] as const) {
  const p = `${REPO}/download/DIR-DEEP-DISCOVERY-001/${file}`;
  if (!existsSync(p)) { review[k] = { found: false }; continue; }
  const j = JSON.parse(await Bun.file(p).text());
  review[k] = {
    found: true,
    sweep: j.sweep,
    sessionRole: j.session?.tokenRole,
    dataEndpoints: (j.dataEndpoints ?? []).map((e: any) => e.path ?? e.endpoint ?? e).slice(0, 40),
    estatePoolFile: existsSync(`${REPO}/download/DIR-DEEP-DISCOVERY-001/${k}-estate-pool.json`),
  };
}
out.deepDiscoveryReview = review;

// ─── ۵) پرچم چارتر روی KSH/RLM (+ AZM برای تست C) ───
const charter = (db.query("SELECT code, name, isActive, authorizationStatus, shareholderSince, councilMemberSince, equityPercentage FROM DepartmentRegistry").all() as any[])
  .map((r) => ({
    code: r.code,
    name: r.name,
    isActive: Boolean(r.isActive),
    authorizationStatus: r.authorizationStatus,
    charterActive: r.authorizationStatus === "owner_shareholder_council_member",
    shareholderSince: r.shareholderSince,
    councilMemberSince: r.councilMemberSince,
    equityPercentage: r.equityPercentage,
  }));
out.charter = { departments: charter, kshRlmCharterActive: charter.filter((c) => ["KSH", "RLM"].includes(c.code)).every((c) => c.charterActive) };

db.close();

// ─── AuditLog (قانون ۲۰) ───
const db2 = new Database(`${REPO}/db/custom.db`);
db2.query("INSERT INTO AuditLog (id, action, actor, detail, createdAt, operation, entityType, recordCount, accessScope, tenantId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
  .run(randomUUID(), "MIRROR_001_PHASE0", "glm", JSON.stringify({ vaultDepts: Object.keys(vaultStatus), relayFresh: out.relay, backupBytes: dbSize }), NOW, "phase0-gate", "directive", 1, "OWNER", "melk-tabriz");
db2.close();

// ─── چاپ خلاصهٔ خوانا ───
console.log("═".repeat(72));
console.log("فاز ۰ — DIR-KSH-RLM-AZM-MIRROR-001");
console.log("═".repeat(72));
for (const [dept, s] of Object.entries<any>(vaultStatus)) {
  if (!s.present) { console.log(`  ${dept}: ❌ غایب`); continue; }
  console.log(`  ${dept}: توکن=${s.claims ? (s.accessTokenAlive ? "زنده ✓" : "منقضی (refresh زنده)") : "?"} · claims=${JSON.stringify(s.claims ?? {})} · refresh تا ${String(s.refreshTokenUntil).slice(0, 10)}`);
}
console.log(`  بکاپ گرم: ${out.hotBackup.ok ? "✓" : "❌"} (${(dbSize / 1048576).toFixed(1)}MB)`);
console.log(`  رله: ${out.relay.anyFresh2min ? "✓ زنده <۲ دقیقه" : "❌ کهنه"}`);
console.log(`  چارتر KSH/RLM: ${out.charter.kshRlmCharterActive ? "✓ فعال" : "❌ غیرفعال"}`);
await Bun.write(`${OUT_DIR}/phase0-status.json`, JSON.stringify(out, null, 2));
console.log(`  شاهد: ${OUT_DIR}/phase0-status.json`);
