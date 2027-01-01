// کالبدشکافی زنجیره — نقطهٔ شکست و خطوط اطراف
import { readListsJournalLines, listsPrimaryJournalPath, listsFortressJournalPath, verifyListsJournalChain, listsLineHash } from "@/lib/lists-survival/journal";
import { readFileSync } from "node:fs";

for (const p of [listsPrimaryJournalPath(), listsFortressJournalPath()]) {
  const raw = readFileSync(p, "utf8").split("\n").filter((s) => s.trim());
  const lines = readListsJournalLines(p);
  const v = verifyListsJournalChain(lines);
  console.log(p, "| lines:", lines.length, "raw:", raw.length, "| ok:", v.ok, "| chained:", v.chained, "| brokenAt:", v.brokenAtIndex);
  if (!v.ok && v.brokenAtIndex != null) {
    for (let i = Math.max(0, v.brokenAtIndex - 1); i <= Math.min(lines.length - 1, v.brokenAtIndex); i++) {
      const l = lines[i];
      const prev = i > 0 ? lines[i - 1].hash : "";
      const recomputed = listsLineHash(l, l.prevHash);
      console.log(`  [${i}] id=${l.id.slice(0, 40)} at=${l.at}`);
      console.log(`      prevHash(line)=${l.prevHash.slice(0, 16)} hash(line)=${l.hash.slice(0, 16)} expect(prev)=${prev.slice(0, 16)} recomputed=${recomputed.slice(0, 16)}`);
    }
  }
}
process.exit(0);
