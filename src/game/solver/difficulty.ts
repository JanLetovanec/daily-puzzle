import type { PuzzleState } from "../puzzle";
import { applyMove, legalMoves, moveKey, type Move } from "./moves";
import { canWin, findWinningLines } from "./search";

export type Choice = { winning: number; legal: number; unsure: number };

export type Difficulty = {
  winningLines: number;
  moveSets: number;
  allLinesFound: boolean;
  choices: Choice[];
  odds: number;
};

const WINNING_LINE_LIMIT = 5000;

function moveSetKey(line: Move[]) {
  return line.map(moveKey).sort().join(" ");
}

function choiceAt(state: PuzzleState, msPerMove: number): Choice {
  const outcomes = legalMoves(state).map((move) => canWin(applyMove(state, move), Date.now() + msPerMove));
  return {
    winning: outcomes.filter((outcome) => outcome !== false).length,
    legal: outcomes.length,
    unsure: outcomes.filter((outcome) => outcome === undefined).length,
  };
}

export function difficultyOf(start: PuzzleState, line: Move[], searchMs: number, msPerMove: number): Difficulty {
  const { lines, complete } = findWinningLines(start, WINNING_LINE_LIMIT, Date.now() + searchMs);
  const choices: Choice[] = [];
  let state = start;
  for (const move of line) {
    choices.push(choiceAt(state, msPerMove));
    state = applyMove(state, move);
  }
  return {
    winningLines: lines.length,
    moveSets: new Set(lines.map(moveSetKey)).size,
    allLinesFound: complete,
    choices,
    odds: choices.reduce((total, { winning, legal }) => total + Math.log10(winning / legal), 0),
  };
}

export function describeDifficulty({ winningLines, moveSets, allLinesFound, choices, odds }: Difficulty): string[] {
  const more = allLinesFound ? "" : "+";
  const unsure = choices.reduce((total, choice) => total + choice.unsure, 0);
  return [
    `Winning lines: ${winningLines}${more}, from ${moveSets}${more} different sets of moves.`,
    `Winning share of the moves at each step: ${choices.map(({ winning, legal }) => `${winning}/${legal}`).join(" ")}`,
    ...(unsure > 0 ? [`? ${unsure} moves ran out of time and count as winning, so the score is too easy.`] : []),
    `Score: ${odds.toFixed(2)} (log10 of the odds that random legal moves win; lower is harder).`,
  ];
}
