import { mixWithTile } from "./alchemy";
import { adjacentPositions, directionTo, pathTo, samePosition, step, type Position } from "./board";
import { attack, burnNocturnal, damage, overwatch } from "./combat";
import { tokensYouHave } from "./costs";
import { wadeIntoOoze } from "./ooze";
import {
  findUnit,
  getHero,
  getUnit,
  isFree,
  isHero,
  monsterAt,
  tokensOnTile,
  unitAt,
  updateUnit,
  type PuzzleState,
  type Unit,
} from "./puzzle";
import { endStatusesWithoutTokens, hasStatus, loseStatus, tileStatusesAt } from "./statuses";
import { checkpoint, type StepCause } from "./steps";
import { countOf } from "./tokens";

export type PushResult = { state: PuzzleState; blocked: boolean };

type AfterEntering = (state: PuzzleState, position: Position) => PuzzleState;

const NOTHING_MORE: AfterEntering = (state) => state;

function placeUnit(state: PuzzleState, unitId: string, position: Position): PuzzleState {
  return loseStatus(updateUnit(state, unitId, () => ({ position })), unitId, "blockingArea");
}

function radianceCarried(state: PuzzleState, unitId: string) {
  return countOf(getUnit(state, unitId).tokens, "radiance");
}

function burnOnArrival(state: PuzzleState, unitId: string, carried: number): PuzzleState {
  const unit = findUnit(state, unitId);
  return unit ? burnNocturnal(state, unitId, tokensYouHave(state, unit, "radiance") - carried) : state;
}

function reactToArrival(state: PuzzleState, unitId: string, carried: number): PuzzleState {
  const unit = getUnit(state, unitId);
  if (isHero(unit)) {
    return overwatch(wadeIntoOoze(state, unitId), unitId);
  }
  return overwatch(burnOnArrival(hallowedStrike(state, unit.position), unitId, carried));
}

function enterTile(state: PuzzleState, unitId: string, position: Position, cause: StepCause): PuzzleState {
  const carried = radianceCarried(state, unitId);
  const moved = placeUnit(state, unitId, position);
  return reactToArrival(checkpoint(endStatusesWithoutTokens(mixWithTile(moved, unitId)), cause), unitId, carried);
}

function hallowedStrike(state: PuzzleState, position: Position): PuzzleState {
  const monster = monsterAt(state, position);
  if (!monster || !tileStatusesAt(state, position).includes("hallowed")) {
    return state;
  }
  const radiance = countOf(tokensOnTile(state, position), "radiance");
  return damage(state, monster.id, radiance);
}

function isRooted(unit: Unit | undefined) {
  return unit !== undefined && hasStatus(unit, "rooted");
}

function strainAgainstRoots(state: PuzzleState, unitId: string, direction: Position): PuzzleState {
  const strained = checkpoint(state, { kind: "blocked", unitId, direction });
  return isHero(getUnit(state, unitId)) ? attack(strained, unitId, [unitId], 1) : damage(strained, unitId, 1);
}

function isSlippery(state: PuzzleState, unitId: string) {
  const unit = findUnit(state, unitId);
  return unit !== undefined && tileStatusesAt(state, unit.position).includes("slippery");
}

function slideOn(state: PuzzleState, unitId: string, direction: Position, afterEntering: AfterEntering): PuzzleState {
  let current = state;
  while (isSlippery(current, unitId)) {
    const { state: slid, blocked } = push(current, unitId, direction, 1, unitId);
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
  const { state: hastened, blocked } = push(walked, unitId, direction, 1, unitId);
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
  if (path.length > 0 && isRooted(getUnit(state, unitId))) {
    return strainAgainstRoots(state, unitId, directionTo(previous, path[0]));
  }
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

function isCrushed(state: PuzzleState, pushed: Unit, next: Position) {
  return isRooted(pushed) || isRooted(unitAt(state, next));
}

function crush(state: PuzzleState, pusherId: string, unitIds: string[]) {
  return isHero(getUnit(state, pusherId))
    ? attack(state, pusherId, unitIds, 1)
    : unitIds.reduce((current, unitId) => damage(current, unitId, 1), state);
}

export function push(
  state: PuzzleState,
  unitId: string,
  direction: Position,
  distance: number,
  pusherId: string,
): PushResult {
  let current = state;
  for (let pushed = 0; pushed < distance; pushed++) {
    const unit = getUnit(current, unitId);
    const next = step(unit.position, direction);
    const crushed = isCrushed(current, unit, next);
    if (crushed || !isFree(current, next)) {
      const bumped = checkpoint(current, { kind: "blocked", unitId, direction });
      return { state: crushed ? crush(bumped, pusherId, [unitId]) : bumped, blocked: true };
    }
    current = enterTile(current, unitId, next, { kind: "push", unitId });
    if (!findUnit(current, unitId)) {
      return { state: current, blocked: false };
    }
  }
  return { state: current, blocked: false };
}

export function pushAllAway(state: PuzzleState, pusherId: string, origin: Position): PuzzleState {
  const around = adjacentPositions(origin).flatMap((position) => unitAt(state, position) ?? []);
  const shoves = around.map((unit) => ({ unit, next: step(unit.position, directionTo(origin, unit.position)) }));
  const crushedIds = shoves.filter(({ unit, next }) => isCrushed(state, unit, next)).map(({ unit }) => unit.id);
  const moving = shoves.filter(({ unit, next }) => !crushedIds.includes(unit.id) && isFree(state, next));
  const carried = new Map(moving.map(({ unit }) => [unit.id, radianceCarried(state, unit.id)]));
  if (moving.length === 0) {
    return crush(state, pusherId, crushedIds);
  }
  const moved = moving.reduce(
    (current, { unit, next }) => mixWithTile(placeUnit(current, unit.id, next), unit.id),
    state,
  );
  const unitIds = moving.map(({ unit }) => unit.id);
  const shoved = checkpoint(endStatusesWithoutTokens(moved), { kind: "shove", unitIds });
  const arrived = unitIds.reduce(
    (current, unitId) => (findUnit(current, unitId) ? reactToArrival(current, unitId, carried.get(unitId) ?? 0) : current),
    shoved,
  );
  return crush(arrived, pusherId, crushedIds);
}
