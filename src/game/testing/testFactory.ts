import type { Position } from "../board";
import {
  dummyCryophant,
  dummyFighter,
  dummyLithurge,
  dummyPriest,
  dummyPyromancer,
  dummyRogue,
  dummyTempestarius,
  type ActionId,
  type Hero,
  type HeroClass,
} from "../heroes";
import { classActionIds, emptyLevel, type Level, type PlacedHero, type PlacedMonster } from "../level";
import { MONSTER_TEMPLATES, type Monster, type MonsterKind } from "../monsters";
import { getUnit, tokensOnTile, type PuzzleState, type TileTokens } from "../puzzle";
import type { StatusId, TileStatus } from "../statuses";
import type { Token, TokenType } from "../tokens";

export type TokenCounts = Partial<Record<TokenType, number>>;

export function at(column: number, row: number): Position {
  return { column, row };
}

export function tokens(owned: TokenCounts): Token[] {
  return (Object.entries(owned) as [TokenType, number][]).map(([type, count]) => ({ type, count }));
}

export function counts(tokenList: Token[]): TokenCounts {
  return Object.fromEntries(tokenList.map(({ type, count }) => [type, count]));
}

export function aFighter(position: Position, owned: TokenCounts = {}, statuses: StatusId[] = []): Hero {
  return { ...dummyFighter, position, tokens: tokens(owned), usedActionIds: [], statuses };
}

export function aPriest(position: Position, owned: TokenCounts = {}, statuses: StatusId[] = []): Hero {
  return { ...dummyPriest, position, tokens: tokens(owned), usedActionIds: [], statuses };
}

export function aRogue(position: Position, owned: TokenCounts = {}, statuses: StatusId[] = []): Hero {
  return { ...dummyRogue, position, tokens: tokens(owned), usedActionIds: [], statuses };
}

export function aPyromancer(position: Position, owned: TokenCounts = {}, statuses: StatusId[] = []): Hero {
  return { ...dummyPyromancer, position, tokens: tokens(owned), usedActionIds: [], statuses };
}

export function aTempestarius(position: Position, owned: TokenCounts = {}, statuses: StatusId[] = []): Hero {
  return { ...dummyTempestarius, position, tokens: tokens(owned), usedActionIds: [], statuses };
}

export function aCryophant(position: Position, owned: TokenCounts = {}, statuses: StatusId[] = []): Hero {
  return { ...dummyCryophant, position, tokens: tokens(owned), usedActionIds: [], statuses };
}

export function aLithurge(position: Position, owned: TokenCounts = {}, statuses: StatusId[] = []): Hero {
  return { ...dummyLithurge, position, tokens: tokens(owned), usedActionIds: [], statuses };
}

export function anAlly(id: string, position: Position, owned: TokenCounts = {}, statuses: StatusId[] = []): Hero {
  return { ...aFighter(position, owned, statuses), id, name: "Ally" };
}

function kindNamedBy(id: string): MonsterKind {
  return id in MONSTER_TEMPLATES ? (id as MonsterKind) : "goblin";
}

export function aMonster(
  id: string,
  position: Position,
  hp = 1,
  owned: TokenCounts = {},
  statuses: StatusId[] = [],
): Monster {
  return { id, kind: kindNamedBy(id), name: "Monster", position, hp, tokens: tokens(owned), statuses };
}

export function aTile(position: Position, owned: TokenCounts): TileTokens {
  return { position, tokens: tokens(owned) };
}

export function fogAt(position: Position): TileStatus {
  return { position, status: "fog" };
}

export function slipperyAt(position: Position): TileStatus {
  return { position, status: "slippery" };
}

export function wallAt(position: Position): TileStatus {
  return { position, status: "wall" };
}

export function oozeAt(position: Position): TileStatus {
  return { position, status: "darkOoze" };
}

export function aPuzzle({
  heroes = [],
  monsters = [],
  tiles = [],
  walls = [],
  tileStatuses = [],
  failure,
}: Partial<PuzzleState>): PuzzleState {
  return { heroes, monsters, tiles, walls, tileStatuses, failure };
}

export function aLevel(placed: Partial<Level>): Level {
  return { ...emptyLevel("2026-11-26"), ...placed };
}

export function aPlacedHero(
  heroClass: HeroClass,
  position: Position,
  owned: TokenCounts = {},
  statuses: StatusId[] = [],
): PlacedHero {
  return { heroClass, position, tokens: tokens(owned), statuses, actions: classActionIds(heroClass) };
}

export function withActions(hero: PlacedHero, actions: ActionId[]): PlacedHero {
  return { ...hero, actions };
}

export function aPlacedMonster(
  kind: MonsterKind,
  position: Position,
  owned: TokenCounts = {},
  hp = MONSTER_TEMPLATES[kind].hp,
): PlacedMonster {
  return { kind, position, hp, tokens: tokens(owned) };
}

export function unitCounts(state: PuzzleState, unitId: string) {
  return counts(getUnit(state, unitId).tokens);
}

export function statusesOf(state: PuzzleState, unitId: string) {
  return getUnit(state, unitId).statuses;
}

export function tileCounts(state: PuzzleState, position: Position) {
  return counts(tokensOnTile(state, position));
}

export function fighterIn(state: PuzzleState): Hero {
  const fighter = state.heroes.find((hero) => hero.id === dummyFighter.id);
  if (!fighter) {
    throw new Error("The test puzzle has no Fighter.");
  }
  return fighter;
}
