import { BOARD_COLUMNS, type Position } from "../board";
import { dummyFighter, dummyPriest } from "../heroes";
import type { Monster, MonsterKind } from "../monsters";
import type { PuzzleState } from "../puzzle";
import type { Token, TokenType } from "../tokens";

const SINGLE_TOKEN_TYPES: TokenType[] = [
  "fire",
  "ice",
  "earth",
  "storm",
  "sword",
  "arrow",
  "shield",
  "radiance",
  "darkness",
  "fire",
];

const CROWDED_TILES: [TokenType, number][][] = [
  [["fire", 1], ["earth", 2], ["radiance", 3]],
  [["ice", 2], ["storm", 1], ["darkness", 4]],
  [["sword", 3], ["arrow", 1], ["fire", 2]],
  [["shield", 1], ["earth", 3], ["ice", 2]],
  [["radiance", 2], ["storm", 2], ["sword", 1]],
  [["darkness", 1], ["fire", 5], ["arrow", 2]],
  [["earth", 1], ["ice", 1], ["radiance", 1]],
  [["storm", 3], ["shield", 2], ["darkness", 1]],
  [["fire", 2], ["sword", 2], ["radiance", 4]],
  [["ice", 3], ["arrow", 1], ["earth", 2]],
];

function positionAt(index: number): Position {
  return { column: index % BOARD_COLUMNS, row: Math.floor(index / BOARD_COLUMNS) };
}

function toTokens(entries: [TokenType, number][]): Token[] {
  return entries.map(([type, count]) => ({ type, count }));
}

function monster(id: MonsterKind, name: string, column: number, row: number, hp: number, tokens: Token[] = []): Monster {
  return { id, kind: id, name, position: { column, row }, hp, tokens, statuses: [] };
}

export const tokenTestPuzzle: PuzzleState = {
  heroes: [
    {
      ...dummyFighter,
      tokens: toTokens([["sword", 2], ["storm", 1]]),
    },
    dummyPriest,
  ],
  monsters: [
    monster("goblin", "Goblin", 2, 1, 2, toTokens([["fire", 1]])),
    monster("imp", "Imp", 1, 3, 2, toTokens([["fire", 1]])),
    monster("ogre", "Ogre", 2, 4, 3),
    monster("rat", "Rat", 2, 5, 1),
  ],
  tiles: [
    ...SINGLE_TOKEN_TYPES.map((type, index) => ({
      position: positionAt(index),
      tokens: [{ type, count: 1 }],
    })),
    {
      position: dummyFighter.position,
      tokens: toTokens([["fire", 3], ["darkness", 1]]),
    },
    {
      position: { column: 1, row: 3 },
      tokens: toTokens([["storm", 1]]),
    },
    ...CROWDED_TILES.map((entries, index) => ({
      position: positionAt(index + 4 * BOARD_COLUMNS),
      tokens: toTokens(entries),
    })),
  ],
  walls: [],
  tileStatuses: [],
};
