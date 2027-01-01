// دیباگ: چرا m4 تازه بازنمی‌گردد؟
import { db } from "@/lib/db";
import {
  listsPrimaryJournalPath,
  readListsJournalLines,
  validListsPrefix,
} from "@/lib/lists-survival/journal";
import { runListsReplay } from "@/lib/lists-survival/replay";

const lines = validListsPrefix(readListsJournalLines(listsPrimaryJournalPath()));
const m4s = lines.filter((l) => l.payload.model === "M4" && l.payload.key.includes("m4"));
console.log("M4 lines:", m4s.length);
for (const l of m4s.slice(-3)) {
  console.log(l.id, "| at:", l.at, "| data keys:", Object.keys(l.payload.data ?? {}).join(","), "| createdAt in data:", "createdAt" in (l.payload.data ?? {}));
}
// آخرین استمپ آزمون
const last = m4s[m4s.length - 1];
console.log("LAST:", last?.payload.key);
await db.$executeRawUnsafe(`DELETE FROM ExpertRecord WHERE id = '${last?.payload.key}'`);
const rep = await runListsReplay();
console.log("rep.M4:", JSON.stringify(rep.rowsByModel.M4));
const row = await db.expertRecord.findUnique({ where: { id: last?.payload.key ?? "" } });
console.log("row back:", row?.id, row?.fullName ?? null);
process.exit(0);
