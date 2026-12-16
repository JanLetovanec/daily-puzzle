import { ROOK_DIRECTIONS, isOnBoard, samePosition, step, type Position } from "./board";
import type { Hero } from "./heroes";
import type { Monster } from "./monsters";
import type { MonsterStatusId, TileStatus, TileStatusId } from "./statuses";
import type { Token } from "./tokens";

export type TileTokens = { position: Position; tokens: Token[] };

export type Failure =
  | { heroId: string; monsterName: string; gimmick: MonsterStatusId }
  | { heroId: string; attackerId: string }
  | { heroId: string; hazard: TileStatusId };

export type PuzzleState = {
  heroes: Hero[];
  monsters: Monster[];
  tiles: TileTokens[];
  walls: Position[];
  tileStatuses: TileStatus[];
  failure?: Failure;
  sightings?: string[];
  actionAttack?: ActionAttack;
};

export type ActionAttack = { holy?: boolean; hitIds: string[] };

export type Unit = Hero | Monster;

type UnitChanges = Partial<Pick<Unit, "position" | "tokens">>;

export function isHero(unit: Unit): unit is Hero {
  return "actions" in unit;
}

export function tokensOnTile(state: Pick<PuzzleState, "tiles">, position: Position): Token[] {
  return state.tiles.find((tile) => samePosition(tile.position, position))?.tokens ?? [];
}

export function setTileTokens<State extends Pick<PuzzleState, "tiles">>(
  state: State,
  position: Position,
  tokens: Token[],
): State {
  const otherTiles = state.tiles.filter((tile) => !samePosition(tile.position, position));
  return { ...state, tiles: tokens.length === 0 ? otherTiles : [...otherTiles, { position, tokens }] };
}

export function allUnits(state: PuzzleState): Unit[] {
  return [...state.heroes, ...state.monsters];
}

export function unitAt(state: PuzzleState, position: Position): Unit | undefined {
  return allUnits(state).find((unit) => samePosition(unit.position, position));
}

export function monsterAt(state: PuzzleState, position: Position): Monster | undefined {
  return state.monsters.find((monster) => samePosition(monster.position, position));
}

export function findUnit(state: PuzzleState, id: string): Unit | undefined {
  return allUnits(state).find((unit) => unit.id === id);
}

export function getUnit(state: PuzzleState, id: string): Unit {
  const unit = findUnit(state, id);
  if (!unit) {
    throw new Error(`No unit "${id}" on the board.`);
  }
  return unit;
}

export function getHero(state: PuzzleState, id: string): Hero {
  const hero = state.heroes.find((candidate) => candidate.id === id);
  if (!hero) {
    throw new Error(`No hero "${id}" on the board.`);
  }
  return hero;
}

export function isBoardWall(state: PuzzleState, position: Position) {
  return state.walls.some((wall) => samePosition(wall, position));
}

function hasTileStatus(state: PuzzleState, position: Position, status: TileStatusId) {
  return state.tileStatuses.some((tile) => tile.status === status && samePosition(tile.position, position));
}

export function isWall(state: PuzzleState, position: Position) {
  return isBoardWall(state, position) || hasTileStatus(state, position, "wall");
}

export function isOpen(state: PuzzleState, position: Position) {
  return isOnBoard(position) && !isWall(state, position);
}

export function isFree(state: PuzzleState, position: Position) {
  return isOpen(state, position) && !unitAt(state, position);
}

export function isInFog(state: PuzzleState, position: Position) {
  return hasTileStatus(state, position, "fog");
}

function letsSightThrough(state: PuzzleState, position: Position) {
  return isOpen(state, position) && !isInFog(state, position);
}

export function visibleTiles(state: PuzzleState, origin: Position): Position[] {
  if (isInFog(state, origin)) {
    return [origin];
  }
  return [
    origin,
    ...ROOK_DIRECTIONS.flatMap((direction) => {
      const seen: Position[] = [];
      for (let position = step(origin, direction); letsSightThrough(state, position); position = step(position, direction)) {
        seen.push(position);
        if (unitAt(state, position)) {
          break;
        }
      }
      return seen;
    }),
  ];
}

export function updateUnit(state: PuzzleState, id: string, update: (unit: Unit) => UnitChanges): PuzzleState {
  return {
    ...state,
    heroes: state.heroes.map((hero) => (hero.id === id ? { ...hero, ...update(hero) } : hero)),
    monsters: state.monsters.map((monster) => (monster.id === id ? { ...monster, ...update(monster) } : monster)),
  };
}
