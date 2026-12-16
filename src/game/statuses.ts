import { samePosition, type Position } from "./board";
import { tokensYouHave } from "./costs";
import { tokensOnTile, unitAt, type PuzzleState, type Unit } from "./puzzle";
import { countOf, type TokenType } from "./tokens";

export type HeroStatusId = "blocking" | "blockingArea" | "holy" | "flamingBlade" | "hasted" | "scrying" | "tremorSense";

export type MonsterStatusId =
  | "retaliate"
  | "overwatch"
  | "fireBurst"
  | "evasive"
  | "nocturnal"
  | "spiritWard"
  | "spew";

export type ConditionId = "blinded" | "electrocuted" | "frozen" | "brittle" | "rooted";

export type StatusId = HeroStatusId | MonsterStatusId | ConditionId;

export type TileStatusId = "hallowed" | "fog" | "slippery" | "wall" | "darkOoze";

export type TileStatus = { position: Position; status: TileStatusId };

const HERO_ENDS_WITHOUT: Record<HeroStatusId, TokenType> = {
  blocking: "shield",
  blockingArea: "shield",
  holy: "radiance",
  flamingBlade: "fire",
  hasted: "storm",
  scrying: "ice",
  tremorSense: "earth",
};

const MONSTER_ENDS_WITHOUT: Record<MonsterStatusId, TokenType | undefined> = {
  retaliate: "sword",
  overwatch: "arrow",
  fireBurst: "fire",
  evasive: undefined,
  nocturnal: undefined,
  spiritWard: "shield",
  spew: undefined,
};

const CONDITION_ENDS_WITHOUT: Record<ConditionId, TokenType> = {
  blinded: "darkness",
  electrocuted: "storm",
  frozen: "ice",
  brittle: "ice",
  rooted: "earth",
};

const ENDS_WITHOUT: Record<StatusId, TokenType | undefined> = {
  ...HERO_ENDS_WITHOUT,
  ...MONSTER_ENDS_WITHOUT,
  ...CONDITION_ENDS_WITHOUT,
};

const TILE_ENDS_WITHOUT: Record<TileStatusId, TokenType> = {
  hallowed: "radiance",
  fog: "darkness",
  slippery: "ice",
  wall: "earth",
  darkOoze: "darkness",
};

export const HERO_STATUS_IDS = Object.keys(HERO_ENDS_WITHOUT) as HeroStatusId[];

export function tokenNeededFor(status: StatusId) {
  return ENDS_WITHOUT[status];
}

export function hasStatus(unit: Unit, status: StatusId) {
  return unit.statuses.includes(status);
}

function updateStatuses(state: PuzzleState, unitId: string, update: (statuses: StatusId[]) => StatusId[]): PuzzleState {
  const change = <Changed extends Unit>(unit: Changed) =>
    unit.id === unitId ? { ...unit, statuses: update(unit.statuses) } : unit;
  return { ...state, heroes: state.heroes.map(change), monsters: state.monsters.map(change) };
}

export function gainStatus(state: PuzzleState, unitId: string, status: StatusId): PuzzleState {
  return updateStatuses(state, unitId, (statuses) => (statuses.includes(status) ? statuses : [...statuses, status]));
}

export function loseStatus(state: PuzzleState, unitId: string, status: StatusId): PuzzleState {
  return updateStatuses(state, unitId, (statuses) => statuses.filter((kept) => kept !== status));
}

export function tilesWithStatus(state: PuzzleState, wanted: TileStatusId): Position[] {
  return state.tileStatuses.filter(({ status }) => status === wanted).map(({ position }) => position);
}

export function tileStatusesAt(state: PuzzleState, position: Position): TileStatusId[] {
  return state.tileStatuses.filter((tile) => samePosition(tile.position, position)).map(({ status }) => status);
}

export function gainTileStatus(state: PuzzleState, position: Position, status: TileStatusId): PuzzleState {
  return tileStatusesAt(state, position).includes(status)
    ? state
    : { ...state, tileStatuses: [...state.tileStatuses, { position, status }] };
}

export function clearStatusesAt(state: PuzzleState, position: Position): PuzzleState {
  const unit = unitAt(state, position);
  const cleared = { ...state, tileStatuses: state.tileStatuses.filter((tile) => !samePosition(tile.position, position)) };
  return unit ? updateStatuses(cleared, unit.id, () => []) : cleared;
}

export function endStatusesWithoutTokens(state: PuzzleState): PuzzleState {
  const keepingStatuses = <Kept extends Unit>(unit: Kept) => ({
    ...unit,
    statuses: unit.statuses.filter((status) => {
      const token = ENDS_WITHOUT[status];
      return token === undefined || tokensYouHave(state, unit, token) > 0;
    }),
  });
  return {
    ...state,
    heroes: state.heroes.map(keepingStatuses),
    monsters: state.monsters.map(keepingStatuses),
    tileStatuses: state.tileStatuses.filter(
      ({ position, status }) => countOf(tokensOnTile(state, position), TILE_ENDS_WITHOUT[status]) > 0,
    ),
  };
}
