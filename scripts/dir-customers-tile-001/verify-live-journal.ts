// گواه زنده: وارسی زنجیرهٔ هش ژورنال بقا با ماژول رسمی خود پروژه (نه بازپیاده‌سازی)
import { readFileSync } from "node:fs";
const j = await import("../../src/lib/customer-follow/journal");
for (const path of [j.primaryJournalPath(), j.fortressJournalPath()]) {
  const lines = j.readJournalLines(path);
  const v = j.verifyJournalChain(lines);
  console.log(`${path}: ${lines.length} خط | زنجیره: ${v.ok ? "سالم ✓" : `شکست ✗ (index=${v.brokenAtIndex})`} | زنجیره‌شده: ${v.chained}`);
  if (!v.ok) {
    const raw = readFileSync(path, "utf8").split("\n").filter((s) => s.trim());
    console.log("  خط شکسته:", raw[v.brokenAtIndex ?? 0]?.slice(0, 140));
  }
}
