import { mixWithTile } from "./alchemy";
import { adjacentPositions, directionTo, pathTo, samePosition, step, type Position } from "./board";
import { damage, overwatch } from "./combat";
import {
  findUnit,
  getHero,
  getUnit,
  isFree,
  isHero,
  monsterAt,
  tokensOnTile,
  updateUnit,
  type PuzzleState,
} from "./puzzle";
import { endStatusesWithoutTokens, hasStatus, loseStatus, tileStatusesAt } from "./statuses";
import { checkpoint, type StepCause } from "./steps";
import { countOf } from "./tokens";

export type PushResult = { state: PuzzleState; blocked: boolean };

type AfterEntering = (state: PuzzleState, position: Position) => PuzzleState;

const NOTHING_MORE: AfterEntering = (state) => state;

function enterTile(state: PuzzleState, unitId: string, position: Position, cause: StepCause): PuzzleState {
  const moved = loseStatus(updateUnit(state, unitId, () => ({ position })), unitId, "blockingArea");
  const entered = checkpoint(endStatusesWithoutTokens(mixWithTile(moved, unitId)), cause);
  return isHero(getUnit(entered, unitId)) ? overwatch(entered, unitId) : overwatch(hallowedStrike(entered, position));
}

function hallowedStrike(state: PuzzleState, position: Position): PuzzleState {
  const monster = monsterAt(state, position);
  if (!monster || !tileStatusesAt(state, position).includes("hallowed")) {
    return state;
  }
  const radiance = countOf(tokensOnTile(state, position), "radiance");
  return damage(state, monster.id, radiance);
}

function isSlippery(state: PuzzleState, unitId: string) {
  const unit = findUnit(state, unitId);
  return unit !== undefined && tileStatusesAt(state, unit.position).includes("slippery");
}

function slideOn(state: PuzzleState, unitId: string, direction: Position, afterEntering: AfterEntering): PuzzleState {
  let current = state;
  while (isSlippery(current, unitId)) {
    const { state: slid, blocked } = push(current, unitId, direction, 1);
    const slider = findUnit(slid, unitId);
    if (blocked || !slider) {
      return slid;
    }
    current = afterEntering(slid, slider.position);
  }
  return current;
}

function stepOnward(state: PuzzleState, unitId: string, direction: Position, afterEntering: AfterEntering) {
  const next = step(getUnit(state, unitId).position, direction);
  if (!isFree(state, next)) {
    return { state, stopped: true };
  }
  const entered = afterEntering(enterTile(state, unitId, next, { kind: "walk", unitId }), next);
  const moved = findUnit(entered, unitId) ? slideOn(entered, unitId, direction, afterEntering) : entered;
  return { state: moved, stopped: !findUnit(moved, unitId) };
}

export function walkTo(
  state: PuzzleState,
  unitId: string,
  destination: Position,
  afterEntering = NOTHING_MORE,
): PuzzleState {
  const from = getUnit(state, unitId).position;
  const direction = directionTo(from, destination);
  const walked = moveAlong(state, unitId, pathTo(from, destination), afterEntering);
  const walker = findUnit(walked, unitId);
  if (!walker || !hasStatus(walker, "hasted")) {
    return walked;
  }
  const { state: hastened, blocked } = push(walked, unitId, direction, 1);
  const hastenedWalker = findUnit(hastened, unitId);
  return blocked || !hastenedWalker
    ? hastened
    : slideOn(afterEntering(hastened, hastenedWalker.position), unitId, direction, afterEntering);
}

export function moveAlong(
  state: PuzzleState,
  unitId: string,
  path: Position[],
  afterEntering = NOTHING_MORE,
): PuzzleState {
  let current = state;
  let previous = getUnit(state, unitId).position;
  for (const position of path) {
    const moved = stepOnward(current, unitId, directionTo(previous, position), afterEntering);
    if (moved.stopped) {
      return moved.state;
    }
    current = moved.state;
    previous = position;
  }
  return current;
}

export function teleport(state: PuzzleState, unitId: string, destination: Position): PuzzleState {
  const from = getUnit(state, unitId).position;
  return enterTile(state, unitId, destination, { kind: "teleport", unitId, from });
}

export function evade(state: PuzzleState, heroId: string): PuzzleState {
  return state.monsters.reduce((current, { id }) => {
    const rat = current.monsters.find((monster) => monster.id === id);
    const { position } = getHero(current, heroId);
    if (
      !rat ||
      !hasStatus(rat, "evasive") ||
      hasStatus(rat, "frozen") ||
      !adjacentPositions(position).some((next) => samePosition(next, rat.position))
    ) {
      return current;
    }
    const away = step(rat.position, directionTo(position, rat.position));
    return isFree(current, away) ? moveAlong(current, id, [away]) : current;
  }, state);
}

export function push(state: PuzzleState, unitId: string, direction: Position, distance: number): PushResult {
  let current = state;
  for (let pushed = 0; pushed < distance; pushed++) {
    const next = step(getUnit(current, unitId).position, direction);
    if (!isFree(current, next)) {
      return { state: checkpoint(current, { kind: "blocked", unitId, direction }), blocked: true };
    }
    current = enterTile(current, unitId, next, { kind: "push", unitId });
    if (!findUnit(current, unitId)) {
      return { state: current, blocked: false };
    }
  }
  return { state: current, blocked: false };
}
