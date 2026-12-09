import { gainTokens, putTokens } from "./alchemy";
import {
  DIAGONAL_DIRECTIONS,
  ROOK_DIRECTIONS,
  adjacentPositions,
  directionTo,
  distanceBetween,
  samePosition,
  step,
  straightLineTiles,
  surroundingPositions,
  type Position,
} from "./board";
import { attack } from "./combat";
import { canPay, payCost, tokensYouHave, type Cost } from "./costs";
import type { ActionId, Hero } from "./heroes";
import { evade, push, teleport, walkTo } from "./movement";
import {
  findUnit,
  getUnit,
  isFree,
  isHero,
  isOpen,
  isWall,
  monsterAt,
  setTileTokens,
  tokensOnTile,
  unitAt,
  visibleTiles,
  type PuzzleState,
} from "./puzzle";
import {
  clearStatusesAt,
  endStatusesWithoutTokens,
  gainStatus,
  gainTileStatus,
  hasStatus,
  type StatusId,
} from "./statuses";
import { checkpoint, recordSteps } from "./steps";
import { ELEMENTS, addCount, countOf, type TokenType } from "./tokens";

const ONE_DARKNESS: Cost = { type: "darkness", count: 1 };

type ActionRule = {
  cost?: Cost;
  sightless?: true;
  targets: (state: PuzzleState, hero: Hero) => Position[];
  choices?: (state: PuzzleState, target: Position) => ActionId[];
  resolve: (state: PuzzleState, heroId: string, target: Position, paid: number, choice?: ActionId) => PuzzleState;
};

function self(_state: PuzzleState, hero: Hero) {
  return [hero.position];
}

function selfWithAtLeast(type: TokenType, count: number) {
  return (state: PuzzleState, hero: Hero) => (tokensYouHave(state, hero, type) >= count ? [hero.position] : []);
}

function gain(status: StatusId) {
  return (state: PuzzleState, heroId: string) => gainStatus(state, heroId, status);
}

function adjacentUnits(state: PuzzleState, hero: Hero) {
  return adjacentPositions(hero.position).filter((position) => unitAt(state, position));
}

function unitIdAt(state: PuzzleState, position: Position) {
  const unit = unitAt(state, position);
  if (!unit) {
    throw new Error(`No target unit at ${position.column},${position.row}.`);
  }
  return unit.id;
}

function directionFromUnit(state: PuzzleState, unitId: string, target: Position) {
  return directionTo(getUnit(state, unitId).position, target);
}

function firstUnitInLine(state: PuzzleState, origin: Position, direction: Position) {
  for (let position = step(origin, direction); isOpen(state, position); position = step(position, direction)) {
    if (unitAt(state, position)) {
      return position;
    }
  }
  return undefined;
}

function hasToken(state: PuzzleState, position: Position, type: TokenType) {
  return countOf(tokensOnTile(state, position), type) > 0;
}

function isOnIce(state: PuzzleState, unitId: string) {
  const unit = findUnit(state, unitId);
  return unit !== undefined && hasToken(state, unit.position, "ice");
}

function visibleHeroes(state: PuzzleState, hero: Hero, isEligible: (target: Hero) => boolean) {
  return visibleTiles(state, hero.position).filter((position) => {
    const unit = unitAt(state, position);
    return unit !== undefined && isHero(unit) && isEligible(unit);
  });
}

function heroAt(state: PuzzleState, position: Position) {
  const unit = unitAt(state, position);
  if (!unit || !isHero(unit)) {
    throw new Error(`No hero at ${position.column},${position.row}.`);
  }
  return unit;
}

function giveTokens(state: PuzzleState, position: Position, type: TokenType, count: number) {
  const unit = unitAt(state, position);
  return unit ? gainTokens(state, unit.id, type, count) : putTokens(state, position, type, count);
}

function refreshAction(state: PuzzleState, heroId: string, actionId: ActionId): PuzzleState {
  return {
    ...state,
    heroes: state.heroes.map((hero) =>
      hero.id === heroId ? { ...hero, usedActionIds: hero.usedActionIds.filter((used) => used !== actionId) } : hero,
    ),
  };
}

function connectedTiles(state: PuzzleState, start: Position, type: TokenType) {
  const connected = [start];
  for (let index = 0; index < connected.length; index++) {
    const linked = adjacentPositions(connected[index]).filter(
      (next) => hasToken(state, next, type) && !connected.some((known) => samePosition(known, next)),
    );
    connected.push(...linked);
  }
  return connected;
}

function attackMonstersOn(state: PuzzleState, heroId: string, positions: Position[], amount: number) {
  const monsterIds = positions.flatMap((position) => monsterAt(state, position)?.id ?? []);
  return attack(state, heroId, monsterIds, amount);
}

function hasHeroBeyond(state: PuzzleState, hero: Hero, target: Position) {
  const beyond = unitAt(state, step(target, directionTo(hero.position, target)));
  return beyond !== undefined && isHero(beyond);
}

function skulkAgainIfDark(state: PuzzleState, heroId: string) {
  if (!canPay(state, getUnit(state, heroId), ONE_DARKNESS)) {
    return state;
  }
  const paid = endStatusesWithoutTokens(payCost(state, heroId, ONE_DARKNESS).state);
  return checkpoint(refreshAction(paid, heroId, "skulk"), { kind: "pay" });
}


export const ACTION_RULES: Record<ActionId, ActionRule> = {
  move: {
    sightless: true,
    targets: (state, hero) => straightLineTiles(hero.position, 2, (position) => !isFree(state, position)),
    resolve: (state, heroId, target) => walkTo(state, heroId, target),
  },
  diagonalMove: {
    sightless: true,
    targets: (state, hero) =>
      straightLineTiles(hero.position, 2, (position) => !isFree(state, position), DIAGONAL_DIRECTIONS),
    resolve: (state, heroId, target) => walkTo(state, heroId, target),
  },
  pray: {
    sightless: true,
    targets: self,
    resolve: (state, heroId) => gainTokens(state, heroId, "radiance", 2),
  },
  bless: {
    targets: (state, hero) => visibleTiles(state, hero.position),
    resolve: (state, _heroId, target) =>
      [target, ...adjacentPositions(target)]
        .filter((position) => !isWall(state, position))
        .reduce((current, position) => giveTokens(current, position, "radiance", 1), state),
  },
  haste: {
    cost: { type: "radiance", count: 1 },
    targets: (state, hero) =>
      visibleHeroes(
        state,
        hero,
        (target) => tokensYouHave(state, target, "storm") > 0 && target.usedActionIds.length > 0,
      ),
    choices: (state, target) => heroAt(state, target).usedActionIds,
    resolve: (state, _heroId, target, _paid, choice) => {
      const { id } = heroAt(state, target);
      if (!choice) {
        throw new Error("Haste needs a used action to refresh.");
      }
      return gainStatus(refreshAction(state, id, choice), id, "hasted");
    },
  },
  ward: {
    cost: { type: "radiance", count: 1 },
    targets: (state, hero) => visibleHeroes(state, hero, (target) => tokensYouHave(state, target, "shield") > 0),
    resolve: (state, _heroId, target) => gainStatus(state, heroAt(state, target).id, "blocking"),
  },
  holyFire: {
    targets: (state, hero) => visibleTiles(state, hero.position).filter((position) => hasToken(state, position, "fire")),
    resolve: (state, _heroId, target) =>
      connectedTiles(state, target, "fire").reduce((current, position) => putTokens(current, position, "radiance", 1), state),
  },
  blessedWater: {
    targets: (state, hero) =>
      visibleTiles(state, hero.position).filter(
        (position) => hasToken(state, position, "ice") && hasToken(state, position, "radiance"),
      ),
    resolve: (state, _heroId, target) => {
      const tileTokens = tokensOnTile(state, target);
      const consumed = setTileTokens(state, target, addCount(tileTokens, "radiance", -countOf(tileTokens, "radiance")));
      return clearStatusesAt(consumed, target);
    },
  },
  hallowedGround: {
    cost: { type: "radiance", count: 1 },
    targets: (state, hero) =>
      visibleTiles(state, hero.position).filter((position) => isFree(state, position) && hasToken(state, position, "earth")),
    resolve: (state, _heroId, target) => gainTileStatus(putTokens(state, target, "radiance", 3), target, "hallowed"),
  },
  windUp: {
    sightless: true,
    targets: self,
    resolve: (state, heroId) => gainTokens(state, heroId, "sword", 2),
  },
  elementalBlade: {
    sightless: true,
    targets: self,
    resolve: (state, heroId) => {
      const hero = getUnit(state, heroId);
      const mostNumerous = Math.max(...ELEMENTS.map((element) => tokensYouHave(state, hero, element)));
      return gainTokens(state, heroId, "sword", mostNumerous);
    },
  },
  charge: {
    targets: (state, hero) =>
      ROOK_DIRECTIONS.flatMap((direction) => {
        const target = firstUnitInLine(state, hero.position, direction);
        return target && distanceBetween(hero.position, target) >= 2 ? [target] : [];
      }),
    resolve: (state, heroId, target) => {
      const unitId = unitIdAt(state, target);
      const direction = directionFromUnit(state, heroId, target);
      const arrived = walkTo(state, heroId, step(target, direction, -1));
      const hit = attack(arrived, heroId, [unitId], 1);
      return findUnit(hit, unitId) ? push(hit, unitId, direction, 1).state : hit;
    },
  },
  guard: { sightless: true, targets: selfWithAtLeast("shield", 1), resolve: gain("blocking") },
  standGround: {
    sightless: true,
    targets: selfWithAtLeast("shield", 1),
    resolve: (state, heroId) => {
      const shielded = adjacentPositions(getUnit(state, heroId).position)
        .filter((position) => !isWall(state, position))
        .reduce((current, position) => putTokens(current, position, "shield", 1), state);
      return gainStatus(shielded, heroId, "blockingArea");
    },
  },
  smite: {
    cost: { type: "sword", count: 1 },
    sightless: true,
    targets: selfWithAtLeast("radiance", 1),
    resolve: gain("holy"),
  },
  flamingSlash: {
    cost: { type: "fire", count: 1 },
    sightless: true,
    targets: selfWithAtLeast("fire", 2),
    resolve: gain("flamingBlade"),
  },
  sweep: {
    cost: { type: "sword", count: 1 },
    sightless: true,
    targets: (state, hero) =>
      surroundingPositions(hero.position).some((position) => monsterAt(state, position)) ? [hero.position] : [],
    resolve: (state, heroId) => attackMonstersOn(state, heroId, surroundingPositions(getUnit(state, heroId).position), 1),
  },
  shieldBash: {
    cost: { type: "shield", count: "all" },
    targets: adjacentUnits,
    resolve: (state, heroId, target, paid) =>
      push(state, unitIdAt(state, target), directionFromUnit(state, heroId, target), paid).state,
  },
  shadowBlade: {
    cost: { type: "darkness", count: 1 },
    targets: (state, hero) =>
      adjacentUnits(state, hero).filter((target) => isFree(state, step(target, directionTo(hero.position, target)))),
    resolve: (state, heroId, target) => {
      const beyond = step(target, directionFromUnit(state, heroId, target));
      return teleport(attack(state, heroId, [unitIdAt(state, target)], 1), heroId, beyond);
    },
  },
  pound: {
    cost: { type: "earth", count: 1 },
    targets: adjacentUnits,
    resolve: (state, heroId, target) => {
      const unitId = unitIdAt(state, target);
      const { state: pushed, blocked } = push(state, unitId, directionFromUnit(state, heroId, target), 1);
      return blocked ? attack(pushed, heroId, [unitId], 2) : pushed;
    },
  },
  slidingShove: {
    cost: { type: "ice", count: 1 },
    targets: adjacentUnits,
    resolve: (state, heroId, target) => {
      const unitId = unitIdAt(state, target);
      const direction = directionFromUnit(state, heroId, target);
      let { state: current, blocked } = push(state, unitId, direction, 1);
      while (!blocked && isOnIce(current, unitId)) {
        ({ state: current, blocked } = push(current, unitId, direction, 1));
      }
      return current;
    },
  },
  zap: {
    cost: { type: "storm", count: 1 },
    targets: (state, hero) => adjacentPositions(hero.position).filter((position) => hasToken(state, position, "storm")),
    resolve: (state, heroId, target) => attackMonstersOn(state, heroId, connectedTiles(state, target, "storm"), 1),
  },
  skulk: {
    sightless: true,
    targets: (state, hero) => adjacentPositions(hero.position).filter((position) => isFree(state, position)),
    resolve: (state, heroId, target) => skulkAgainIfDark(walkTo(state, heroId, target), heroId),
  },
  sneak: {
    cost: ONE_DARKNESS,
    targets: (state, hero) =>
      visibleTiles(state, hero.position).filter(
        (position) => isFree(state, position) && hasToken(state, position, "darkness"),
      ),
    resolve: (state, heroId, target) => teleport(state, heroId, target),
  },
  dustBomb: {
    cost: { type: "earth", count: 1 },
    targets: (state, hero) => visibleTiles(state, hero.position),
    resolve: (state, _heroId, target) => putTokens(state, target, "darkness", 1),
  },
  blind: {
    cost: { type: "darkness", count: "all" },
    targets: (state, hero) =>
      visibleTiles(state, hero.position).filter(
        (position) => unitAt(state, position) && !samePosition(position, hero.position),
      ),
    resolve: (state, _heroId, target, paid) => {
      const unitId = unitIdAt(state, target);
      return gainStatus(gainTokens(state, unitId, "darkness", paid), unitId, "blinded");
    },
  },
  backstab: {
    cost: { type: "darkness", count: "all" },
    targets: adjacentUnits,
    resolve: (state, heroId, target, paid) => attack(state, heroId, [unitIdAt(state, target)], paid),
  },
  flank: {
    targets: (state, hero) => adjacentUnits(state, hero).filter((target) => hasHeroBeyond(state, hero, target)),
    resolve: (state, heroId, target) => attack(state, heroId, [unitIdAt(state, target)], 3),
  },
};

export function actionTargets(state: PuzzleState, hero: Hero, actionId: ActionId): Position[] {
  const { sightless, targets } = ACTION_RULES[actionId];
  if (sightless) {
    return targets(state, hero);
  }
  if (hasStatus(hero, "blinded")) {
    return [];
  }
  const seen = visibleTiles(state, hero.position);
  return targets(state, hero).filter((target) => seen.some((position) => samePosition(position, target)));
}

export function slaysAlly(state: PuzzleState, heroId: string, actionId: ActionId, target: Position) {
  const failure = tryPerformAction(state, heroId, actionId, target)?.failure;
  return failure !== undefined && "attackerId" in failure;
}

export function actionChoices(state: PuzzleState, actionId: ActionId, target: Position): ActionId[] | undefined {
  return ACTION_RULES[actionId].choices?.(state, target);
}

export type Availability = "ready" | "failed" | "used" | "cannotPay" | "noTarget";

export function actionAvailability(state: PuzzleState, hero: Hero, actionId: ActionId): Availability {
  const { cost } = ACTION_RULES[actionId];
  if (state.failure) {
    return "failed";
  }
  if (hero.usedActionIds.includes(actionId)) {
    return "used";
  }
  if (cost && !canPay(state, hero, cost)) {
    return "cannotPay";
  }
  return actionTargets(state, hero, actionId).length > 0 ? "ready" : "noTarget";
}

export function isActionAvailable(state: PuzzleState, hero: Hero, actionId: ActionId) {
  return actionAvailability(state, hero, actionId) === "ready";
}

function markUsed(state: PuzzleState, heroId: string, actionId: ActionId): PuzzleState {
  return {
    ...state,
    heroes: state.heroes.map((hero) =>
      hero.id === heroId ? { ...hero, usedActionIds: [...hero.usedActionIds, actionId] } : hero,
    ),
  };
}

export function performAction(
  state: PuzzleState,
  heroId: string,
  actionId: ActionId,
  target: Position,
  choice?: ActionId,
) {
  const performed = tryPerformAction(state, heroId, actionId, target, choice);
  if (!performed) {
    throw new Error(`"${heroId}" cannot use ${actionId} on ${target.column},${target.row}${choice ? ` (${choice})` : ""}.`);
  }
  return performed;
}

export function tryPerformAction(
  state: PuzzleState,
  heroId: string,
  actionId: ActionId,
  target: Position,
  choice?: ActionId,
): PuzzleState | undefined {
  const hero = state.heroes.find((candidate) => candidate.id === heroId);
  if (
    !hero ||
    !isActionAvailable(state, hero, actionId) ||
    !actionTargets(state, hero, actionId).some((candidate) => samePosition(candidate, target))
  ) {
    return undefined;
  }
  const choices = actionChoices(state, actionId, target);
  if (choices && (!choice || !choices.includes(choice))) {
    return undefined;
  }
  const { cost, resolve } = ACTION_RULES[actionId];
  const used = markUsed(state, heroId, actionId);
  const { state: paidState, paid } = cost ? payCost(used, heroId, cost) : { state: used, paid: 0 };
  const settled = endStatusesWithoutTokens(paidState);
  const resolved = resolve(cost ? checkpoint(settled, { kind: "pay" }) : settled, heroId, target, paid, choice);
  return endStatusesWithoutTokens(evade(endStatusesWithoutTokens(resolved), heroId));
}

export function performActionSteps(
  state: PuzzleState,
  heroId: string,
  actionId: ActionId,
  target: Position,
  choice?: ActionId,
) {
  return recordSteps(() => performAction(state, heroId, actionId, target, choice));
}
