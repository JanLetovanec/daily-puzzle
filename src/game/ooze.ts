import { putTokens } from "./alchemy";
import { adjacentPositions, samePosition, type Position } from "./board";
import { harmHeroByHazard } from "./combat";
import { getHero, isOpen, type PuzzleState } from "./puzzle";
import { endStatusesWithoutTokens, gainTileStatus, hasStatus, tileStatusesAt, tilesWithStatus } from "./statuses";
import { checkpoint } from "./steps";

function isOozing(state: PuzzleState, position: Position) {
  return tileStatusesAt(state, position).includes("darkOoze");
}

function floodFront(state: PuzzleState, sources: Position[]) {
  return sources
    .flatMap(adjacentPositions)
    .filter((position) => isOpen(state, position) && !isOozing(state, position))
    .filter((position, index, front) => front.findIndex((known) => samePosition(known, position)) === index);
}

export function spew(state: PuzzleState): PuzzleState {
  const toads = state.monsters.filter((monster) => hasStatus(monster, "spew") && !hasStatus(monster, "frozen"));
  if (toads.length === 0) {
    return state;
  }
  const sources = [...toads.map(({ position }) => position), ...tilesWithStatus(state, "darkOoze")];
  const front = floodFront(state, sources);
  if (front.length === 0) {
    return state;
  }
  const flooded = front.reduce(
    (current, position) => gainTileStatus(putTokens(current, position, "darkness", 1), position, "darkOoze"),
    state,
  );
  return checkpoint(endStatusesWithoutTokens(flooded), { kind: "effect" });
}

export function wadeIntoOoze(state: PuzzleState, heroId: string): PuzzleState {
  return isOozing(state, getHero(state, heroId).position) ? harmHeroByHazard(state, heroId, "darkOoze") : state;
}
