import { putTokens } from "./alchemy";
import { adjacentPositions, samePosition, type Position } from "./board";
import { harmHeroByHazard } from "./combat";
import { getHero, isOpen, tokensOnTile, type PuzzleState } from "./puzzle";
import { endStatusesWithoutTokens, gainTileStatus, hasStatus, tileStatusesAt, tilesWithStatus } from "./statuses";
import { checkpoint } from "./steps";
import { countOf } from "./tokens";

function isOozing(state: PuzzleState, position: Position) {
  return tileStatusesAt(state, position).includes("darkOoze");
}

function isDarkened(state: PuzzleState, position: Position) {
  return countOf(tokensOnTile(state, position), "darkness") > 0;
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
    (current, position) =>
      isDarkened(current, position)
        ? gainTileStatus(current, position, "darkOoze")
        : putTokens(current, position, "darkness", 1),
    state,
  );
  const settled = checkpoint(endStatusesWithoutTokens(flooded), { kind: "effect" });
  return settled.heroes
    .filter((hero) => isOozing(settled, hero.position) && !isOozing(state, hero.position))
    .reduce((current, hero) => harmHeroByHazard(current, hero.id, "darkOoze"), settled);
}

export function wadeIntoOoze(state: PuzzleState, heroId: string): PuzzleState {
  return isOozing(state, getHero(state, heroId).position) ? harmHeroByHazard(state, heroId, "darkOoze") : state;
}
