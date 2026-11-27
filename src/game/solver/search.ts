import type { PuzzleState } from "../puzzle";
import { applyMove, isWon, legalMoves, stateKey, type Move } from "./moves";

export type LineSearch = { lines: Move[][]; complete: boolean };

export function findWinningLines(root: PuzzleState, limit: number, deadline: number): LineSearch {
  const hopeless = new Set<string>();
  const lines: Move[][] = [];
  let timedOut = false;
  const isStopping = () => timedOut || lines.length >= limit;

  function explore(state: PuzzleState, line: Move[]): boolean {
    if (isWon(state)) {
      lines.push(line);
      return true;
    }
    if (state.failure) {
      return false;
    }
    const key = stateKey(state);
    if (hopeless.has(key)) {
      return false;
    }
    if (Date.now() > deadline) {
      timedOut = true;
      return false;
    }
    let won = false;
    for (const move of legalMoves(state)) {
      won = explore(applyMove(state, move), [...line, move]) || won;
      if (isStopping()) {
        return won;
      }
    }
    if (!won) {
      hopeless.add(key);
    }
    return won;
  }

  explore(root, []);
  return { lines, complete: !isStopping() };
}

export function canWin(root: PuzzleState, deadline: number): boolean | undefined {
  const { lines, complete } = findWinningLines(root, 1, deadline);
  if (lines.length > 0) {
    return true;
  }
  return complete ? false : undefined;
}
