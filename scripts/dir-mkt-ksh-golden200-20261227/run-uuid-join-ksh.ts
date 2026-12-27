/**
 * DIR-MKT-KSH-GOLDEN200-20261227 · اجرای دستی پیوند UUID متقاضی KSH
 * روی بیلد زنده (سقف تازهٔ ۲۸۰) — از روت تستی محلی با import مستقیم ماژول.
 */
import { PrismaClient } from "@prisma/client";

async function main() {
  const db = new PrismaClient();
  const { runGoldenApplicantUuidJoin } = await import("../../src/lib/integrations/jahat/applicant-uuid-join");
  const j = await runGoldenApplicantUuidJoin(db, "kalanshahr", { source: "manual" });
  console.log(JSON.stringify({
    state: j.state, ran: j.ran, applicantsSeen: j.applicantsSeen, directPhones: j.directPhones,
    ownersIndexed: j.ownersIndexed, uuidJoined: j.uuidJoined, mobilePatched: j.mobilePatched,
    biasSkipped: j.biasSkipped, ambiguousOwners: j.ambiguousOwners,
    estatesWalked: j.estatesWalked, seedsWalked: j.seedsWalked, durationMs: j.durationMs,
    detail: j.detail,
  }, null, 1));
  await db.$disconnect();
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
