import { performActionSteps } from "../actions";
import { samePosition, type Position } from "../board";
import { puzzleFromLevel, type Level } from "../level";
import { MONSTER_TEMPLATES } from "../monsters";
import { tokensOnTile, type PuzzleState } from "../puzzle";
import { OPPOSING_PAIRS, countOf, type Token, type TokenType } from "../tokens";
import type { Move } from "./moves";

export type Interest = {
  alchemy: number;
  floorTokensUsed: number;
  gimmicksDisarmed: number;
  heroStartTokens: number;
  score: number;
};

const WEIGHTS: Record<Exclude<keyof Interest, "score">, number> = {
  alchemy: 3,
  floorTokensUsed: 2,
  gimmicksDisarmed: 3,
  heroStartTokens: -1,
};

function solutionStates(level: Level, line: Move[]) {
  const states = [puzzleFromLevel(level)];
  for (const { heroId, actionId, target, choice } of line) {
    const steps = performActionSteps(states[states.length - 1], heroId, actionId, target, choice);
    states.push(...steps.map(({ state }) => state));
  }
  return states;
}

function tokenTotal(tokens: Token[], type?: TokenType) {
  return tokens.reduce((total, token) => total + (type === undefined || token.type === type ? token.count : 0), 0);
}

function boardTotal(state: PuzzleState, type: TokenType) {
  const holders = [...state.tiles, ...state.heroes, ...state.monsters];
  return holders.reduce((total, { tokens }) => total + tokenTotal(tokens, type), 0);
}

function cancelledBetween(before: PuzzleState, after: PuzzleState) {
  return OPPOSING_PAIRS.reduce((total, [first, second]) => {
    const firstLost = Math.max(0, boardTotal(before, first) - boardTotal(after, first));
    const secondLost = Math.max(0, boardTotal(before, second) - boardTotal(after, second));
    return total + Math.min(firstLost, secondLost);
  }, 0);
}

function floorTokensUsed(start: PuzzleState, end: PuzzleState) {
  return start.tiles.reduce(
    (total, { position, tokens }) =>
      total +
      tokens.reduce((used, { type, count }) => used + Math.max(0, count - countOf(tokensOnTile(end, position), type)), 0),
    0,
  );
}

function gimmicksDisarmed(states: PuzzleState[]) {
  const [start] = states;
  return start.monsters.filter(({ id, kind }) =>
    states.some((state) => {
      const monster = state.monsters.find((candidate) => candidate.id === id);
      return monster !== undefined && !monster.statuses.includes(MONSTER_TEMPLATES[kind].gimmick);
    }),
  ).length;
}

export function interestOf(level: Level, line: Move[]): Interest {
  const states = solutionStates(level, line);
  const [start] = states;
  const parts = {
    alchemy: states.slice(1).reduce((total, state, index) => total + cancelledBetween(states[index], state), 0),
    floorTokensUsed: floorTokensUsed(start, states[states.length - 1]),
    gimmicksDisarmed: gimmicksDisarmed(states),
    heroStartTokens: start.heroes.reduce((total, { tokens }) => total + tokenTotal(tokens), 0),
  };
  const score = (Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]).reduce(
    (total, part) => total + WEIGHTS[part] * parts[part],
    0,
  );
  return { ...parts, score };
}

export function describeInterest({ score, alchemy, floorTokensUsed, gimmicksDisarmed, heroStartTokens }: Interest) {
  return (
    `Interest ${score}: ${alchemy} alchemy, ${floorTokensUsed} floor tokens used, ` +
    `${gimmicksDisarmed} gimmicks disarmed, ${heroStartTokens} hero starting tokens`
  );
}

export function solutionTiles(level: Level, line: Move[]): Position[] {
  const visited = solutionStates(level, line).flatMap(({ heroes, monsters }) =>
    [...heroes, ...monsters].map(({ position }) => position),
  );
  return visited.filter((position, index) => visited.findIndex((other) => samePosition(other, position)) === index);
}
