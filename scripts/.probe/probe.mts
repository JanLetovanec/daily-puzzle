import { readFileSync } from "node:fs";
import { puzzleFromLevel } from "../../src/game/level";
import { canWin, findWinningLines } from "../../src/game/solver/search";
import { applyMove, describeLine, describeMove, legalMoves, moveKey } from "../../src/game/solver/moves";

const [file, limit = "2000", seconds = "60"] = process.argv.slice(2);
const level = JSON.parse(readFileSync(file, "utf8"));
const start = puzzleFromLevel(level);
const { lines, complete } = findWinningLines(start, Number(limit), Date.now() + Number(seconds) * 1000);
const sets = new Map<string, number>();
for (const line of lines) {
  const key = line.map(moveKey).sort().join(" ");
  sets.set(key, (sets.get(key) ?? 0) + 1);
}
console.log(`${lines.length} lines, complete: ${complete}, distinct move sets: ${sets.size}`);
const shown = new Set<string>();
for (const line of lines) {
  const key = line.map(moveKey).sort().join(" ");
  if (shown.has(key)) continue;
  shown.add(key);
  console.log(`${line.length} (x${sets.get(key)}): ${describeLine(start, line)}`);
  if (shown.size >= 6) break;
}
if (lines[0]) {
  let state = start;
  const widths: string[] = [];
  let odds = 0;
  for (const move of lines[0]) {
    const moves = legalMoves(state);
    const good = moves.filter((m) => canWin(applyMove(state, m), Date.now() + 5000) !== false);
    widths.push(`${good.length}/${moves.length}`);
    odds += Math.log10(good.length / moves.length);
    state = applyMove(state, move);
  }
  console.log(`winnable/legal along line 1: ${widths.join(" ")}  log10 odds: ${odds.toFixed(2)}`);
  const firstGood = legalMoves(start).filter((m) => canWin(applyMove(start, m), Date.now() + 5000) !== false);
  console.log(`winning first moves: ${firstGood.map((m) => describeMove(start, m)).join("; ")}`);
}
