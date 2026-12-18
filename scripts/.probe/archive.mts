import { puzzleFromLevel } from "../../src/game/level";
import { readFileSync } from "node:fs";
import { parseArchive } from "../../src/game/puzzles/archive";
const ARCHIVE = parseArchive(JSON.parse(readFileSync("src/game/puzzles/archive.json", "utf8")));
import { applyMove, isWon, legalMoves } from "../../src/game/solver/moves";

const runs = 5000;
for (const { id, solution, level } of ARCHIVE) {
  const start = puzzleFromLevel(level);
  let wins = 0;
  for (let i = 0; i < runs; i++) {
    let state = start;
    for (;;) {
      const moves = legalMoves(state);
      if (moves.length === 0) break;
      state = applyMove(state, moves[Math.floor(Math.random() * moves.length)]);
      if (state.failure) break;
      if (isWon(state)) { wins++; break; }
    }
  }
  console.log(`#${id} ${solution.split(",").length} steps: ${wins}/${runs}`);
}
