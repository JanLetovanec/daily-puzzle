import { readFileSync } from "node:fs";
import { puzzleFromLevel } from "../../src/game/level";
import { parseArchive } from "../../src/game/puzzles/archive";
import { canWin, findWinningLines } from "../../src/game/solver/search";
import { applyMove, legalMoves } from "../../src/game/solver/moves";
const ARCHIVE = parseArchive(JSON.parse(readFileSync("src/game/puzzles/archive.json", "utf8")));
for (const { id, level } of ARCHIVE) {
  const start = puzzleFromLevel(level);
  const { lines } = findWinningLines(start, 1, Date.now() + 20000);
  if (!lines[0]) { console.log(`#${id} no line`); continue; }
  let state = start;
  let odds = 0;
  for (const move of lines[0]) {
    const moves = legalMoves(state);
    const good = moves.filter((m) => canWin(applyMove(state, m), Date.now() + 3000) !== false);
    odds += Math.log10(good.length / moves.length);
    state = applyMove(state, move);
  }
  console.log(`#${id} ${lines[0].length} steps, log10 odds ${odds.toFixed(2)}`);
}
