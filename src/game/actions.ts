import { gainTokens, putTokens } from "./alchemy";
import {
  BOARD_COLUMNS,
  BOARD_ROWS,
  DIAGONAL_DIRECTIONS,
  ROOK_DIRECTIONS,
  adjacentPositions,
  allPositions,
  directionTo,
  distanceBetween,
  isOnBoard,
  pathTo,
  samePosition,
  step,
  straightLineTiles,
  surroundingPositions,
  type Position,
} from "./board";
import {
  attack,
  burnNocturnal,
  finishAttacking,
  overwatch,
  slay,
  startAttacking,
  startWatching,
  stopWatching,
} from "./combat";
import { canPay, payCost, tokensYouHave, type Cost, type Payment } from "./costs";
import type { ActionId, Hero } from "./heroes";
import { evade, push, pushAllAway, teleport, walkTo } from "./movement";
import { spew } from "./ooze";
import {
  findUnit,
  getHero,
  getUnit,
  isFree,
  isBoardWall,
  isHero,
  isOpen,
  isWall,
  monsterAt,
  setTileTokens,
  tokensOnTile,
  unitAt,
  updateUnit,
  visibleTiles,
  type PuzzleState,
  type Unit,
} from "./puzzle";
import {
  clearStatusesAt,
  endStatusesWithoutTokens,
  gainStatus,
  gainTileStatus,
  hasStatus,
  type StatusId,
} from "./statuses";
import { checkpoint, recordSteps, unrecorded } from "./steps";
import { ELEMENTS, addCount, countOf, isTokenType, type TokenType } from "./tokens";

const ONE_DARKNESS: Cost = { type: "darkness", count: 1 };

const ONE_FIRE: Cost = { type: "fire", count: 1 };

const ONE_STORM: Cost = { type: "storm", count: 1 };

const ONE_ICE: Cost = { type: "ice", count: 1 };

const ONE_EARTH: Cost = { type: "earth", count: 1 };

const LONGEST_LINE = Math.max(BOARD_COLUMNS, BOARD_ROWS);

export type OptionChoice = ActionId | TokenType;

export type ActionChoice = OptionChoice | Position;

export function isTileChoice(choice: ActionChoice): choice is Position {
  return typeof choice === "object";
}

export function isOptionChoice(choice: ActionChoice): choice is OptionChoice {
  return !isTileChoice(choice);
}

export function isTokenChoice(choice: ActionChoice): choice is TokenType {
  return !isTileChoice(choice) && isTokenType(choice);
}

export function isRefreshChoice(choice: ActionChoice): choice is ActionId {
  return !isTileChoice(choice) && !isTokenType(choice);
}

export function choiceKey(choice: ActionChoice) {
  return isTileChoice(choice) ? `${choice.column},${choice.row}` : choice;
}

function sameChoice(first: ActionChoice, second: ActionChoice) {
  return isTileChoice(first) && isTileChoice(second) ? samePosition(first, second) : first === second;
}

type ActionRule = {
  cost?: Cost;
  extraCost?: Cost;
  sightless?: true;
  movesYou?: true;
  targets: (state: PuzzleState, hero: Hero) => Position[];
  choices?: (state: PuzzleState, hero: Hero, target: Position) => ActionChoice[];
  resolve: (state: PuzzleState, heroId: string, target: Position, paid: number, choice?: ActionChoice) => PuzzleState;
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

function isNew(known: Position[]) {
  return (position: Position) => !known.some((seen) => samePosition(seen, position));
}

function withoutRepeats(positions: Position[]) {
  return positions.filter((position, index) => isNew(positions.slice(0, index))(position));
}

function tremorTiles(state: PuzzleState, { column, row }: Position) {
  return allPositions().filter(
    (position) => (position.column === column || position.row === row) && !isBoardWall(state, position),
  );
}

function isHiddenByNight(state: PuzzleState, position: Position) {
  const monster = monsterAt(state, position);
  return monster !== undefined && hasStatus(monster, "nocturnal") && tokensYouHave(state, monster, "darkness") > 0;
}

function eyesight(state: PuzzleState, origin: Position) {
  return visibleTiles(state, origin).filter((position) => !isHiddenByNight(state, position));
}

function heroSight(state: PuzzleState, hero: Hero) {
  const sensed = hasStatus(hero, "tremorSense") ? tremorTiles(state, hero.position) : [];
  if (hasStatus(hero, "blinded")) {
    return sensed;
  }
  const scried = hasStatus(hero, "scrying")
    ? allPositions().filter((position) => tokensOn(state, position, "ice") > 0)
    : [];
  return withoutRepeats([...eyesight(state, hero.position), ...scried, ...sensed]);
}

function visibleHeroes(state: PuzzleState, hero: Hero, isEligible: (target: Hero) => boolean) {
  return heroSight(state, hero).filter((position) => {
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

function shine(state: PuzzleState, position: Position, place: (state: PuzzleState) => PuzzleState) {
  const unit = unitAt(state, position);
  if (!unit) {
    return place(state);
  }
  const before = tokensYouHave(state, unit, "radiance");
  const lit = endStatusesWithoutTokens(place(state));
  return burnNocturnal(lit, unit.id, tokensYouHave(lit, getUnit(lit, unit.id), "radiance") - before);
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

function otherUnitsInSight(state: PuzzleState, hero: Hero, isEligible: (target: Unit) => boolean) {
  return heroSight(state, hero).filter((position) => {
    const unit = unitAt(state, position);
    return unit !== undefined && unit.id !== hero.id && isEligible(unit);
  });
}

function withoutTileTokens(state: PuzzleState, position: Position, type: TokenType) {
  const tileTokens = tokensOnTile(state, position);
  return setTileTokens(state, position, addCount(tileTokens, type, -countOf(tileTokens, type)));
}

function withoutTokensYouHave(state: PuzzleState, unitId: string, type: TokenType) {
  const { position } = getUnit(state, unitId);
  const unitCleared = updateUnit(state, unitId, (unit) => ({
    tokens: addCount(unit.tokens, type, -countOf(unit.tokens, type)),
  }));
  return withoutTileTokens(unitCleared, position, type);
}

function hasElement(state: PuzzleState, position: Position) {
  return ELEMENTS.some((element) => hasToken(state, position, element));
}

function takeElements(state: PuzzleState, heroId: string, position: Position) {
  return ELEMENTS.reduce((current, element) => {
    const count = countOf(tokensOnTile(current, position), element);
    return count > 0 ? gainTokens(withoutTileTokens(current, position, element), heroId, element, count) : current;
  }, state);
}

function tokensOn(state: PuzzleState, position: Position, type: TokenType) {
  return countOf(tokensOnTile(state, position), type) + countOf(unitAt(state, position)?.tokens ?? [], type);
}

function hasMonsterAround(state: PuzzleState, position: Position) {
  return [position, ...adjacentPositions(position)].some((nearby) => monsterAt(state, nearby));
}

function blastOffLandings(state: PuzzleState, hero: Hero) {
  const reach = tokensYouHave(state, hero, "fire");
  return ROOK_DIRECTIONS.flatMap((direction) => {
    if (isFree(state, step(hero.position, direction, -1))) {
      return [];
    }
    const path = straightLineTiles(hero.position, reach, (position) => !isFree(state, position), [direction]);
    return path.slice(-1);
  });
}

function tileChoice(choice: ActionChoice | undefined, actionName: string): Position {
  if (!choice || !isTileChoice(choice)) {
    throw new Error(`${actionName} needs a second tile.`);
  }
  return choice;
}

function linesFrom(state: PuzzleState, origin: Position, directions = ROOK_DIRECTIONS) {
  return straightLineTiles(origin, LONGEST_LINE, (position) => isWall(state, position), directions);
}

function circuitEnds(state: PuzzleState, hero: Hero, earthEnd: Position) {
  const taken = directionTo(hero.position, earthEnd);
  return linesFrom(
    state,
    hero.position,
    ROOK_DIRECTIONS.filter((direction) => !samePosition(direction, taken)),
  );
}

function tilesBetween(from: Position, to: Position) {
  return pathTo(from, to).slice(0, -1);
}

function freeTilesAround(state: PuzzleState, position: Position) {
  return adjacentPositions(position).filter((next) => isFree(state, next));
}

function isElectrocutable(state: PuzzleState, position: Position) {
  const monster = monsterAt(state, position);
  return (
    monster !== undefined && tokensYouHave(state, monster, "ice") > 0 && tokensYouHave(state, monster, "storm") > 0
  );
}

function electrocuteChain(state: PuzzleState, target: Position) {
  return connectedTiles(state, target, "storm").reduce((current, position) => {
    const monster = monsterAt(current, position);
    if (!monster) {
      return current;
    }
    const disarmed = withoutTokensYouHave(withoutTokensYouHave(current, monster.id, "sword"), monster.id, "arrow");
    return gainStatus(disarmed, monster.id, "electrocuted");
  }, state);
}

function overchargeBlast(state: PuzzleState, target: Position) {
  const { id } = heroAt(state, target);
  const drained = endStatusesWithoutTokens(withoutTokensYouHave(state, id, "storm"));
  const blasted = attackMonstersOn(drained, id, surroundingPositions(target), 1);
  return surroundingPositions(target)
    .filter((position) => !isBoardWall(state, position))
    .reduce((current, position) => putTokens(current, position, "storm", 1), blasted);
}

function overchargeRefreshes(state: PuzzleState, hero: Hero, target: Position): ActionChoice[] {
  return unrecorded(() => {
    const { state: paid } = payActionCosts(markUsed(state, hero.id, "overcharge"), hero.id, ACTION_RULES.overcharge);
    const blasted = overchargeBlast(paid, target);
    return blasted.monsters.length < paid.monsters.length ? heroAt(paid, target).usedActionIds : [];
  });
}

function unitsWithAtLeast(
  state: PuzzleState,
  hero: Hero,
  type: TokenType,
  count: number,
  isEligible: (unit: Unit) => boolean = () => true,
) {
  return heroSight(state, hero).filter((position) => {
    const unit = unitAt(state, position);
    return unit !== undefined && isEligible(unit) && tokensYouHave(state, unit, type) >= count;
  });
}

function isMonster(unit: Unit) {
  return !isHero(unit);
}

function streamTargets(state: PuzzleState, source: Position) {
  return adjacentPositions(source).filter((position) => unitAt(state, position));
}

function chill(state: PuzzleState, heroId: string, target: Position) {
  return tokensOn(state, target, "ice") > 0
    ? gainTokens(putTokens(state, target, "ice", 2), heroId, "ice", 1)
    : putTokens(state, target, "ice", 1);
}

function frostWalk(state: PuzzleState, heroId: string, target: Position) {
  const iced = putTokens(state, getUnit(state, heroId).position, "ice", 1);
  return walkTo(iced, heroId, target, (current, position) => putTokens(current, position, "ice", 1));
}

function excavatedEarth(state: PuzzleState, position: Position) {
  return ROOK_DIRECTIONS.map((direction) => step(position, direction)).filter(
    (next) => !isOnBoard(next) || isWall(state, next),
  ).length;
}

function stompTargets(state: PuzzleState, hero: Hero) {
  return hasStatus(hero, "rooted") ? [hero.position] : [hero.position, ...freeTilesAround(state, hero.position)];
}

function stomp(state: PuzzleState, heroId: string, target: Position) {
  const stayed = samePosition(getUnit(state, heroId).position, target);
  const stomped = stayed ? state : walkTo(state, heroId, target);
  const { position } = getUnit(stomped, heroId);
  const quaked = adjacentPositions(position)
    .filter((tile) => !isBoardWall(stomped, tile))
    .reduce((current, tile) => putTokens(current, tile, "earth", 1), stomped);
  return pushAllAway(quaked, heroId, position);
}

function canBePetrified(state: PuzzleState, unit: Unit) {
  return !isHero(unit) && tokensYouHave(state, unit, "earth") >= unit.hp;
}

function petrify(state: PuzzleState, target: Position) {
  const monster = monsterAt(state, target);
  if (!monster) {
    throw new Error(`No monster to petrify at ${target.column},${target.row}.`);
  }
  const earth = tokensYouHave(state, monster, "earth");
  const statue = putTokens(withoutTokensYouHave(state, monster.id, "earth"), target, "earth", earth);
  return slay(gainTileStatus(statue, target, "wall"), monster.id);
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
    movesYou: true,
    sightless: true,
    targets: (state, hero) => straightLineTiles(hero.position, 2, (position) => !isFree(state, position)),
    resolve: (state, heroId, target) => walkTo(state, heroId, target),
  },
  diagonalMove: {
    movesYou: true,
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
    targets: heroSight,
    resolve: (state, _heroId, target) =>
      [target, ...adjacentPositions(target)]
        .filter((position) => !isBoardWall(state, position))
        .reduce(
          (current, position) =>
            shine(current, position, (unlit) => giveTokens(unlit, position, "radiance", 1)),
          state,
        ),
  },
  haste: {
    cost: { type: "radiance", count: 1 },
    targets: (state, hero) =>
      visibleHeroes(
        state,
        hero,
        (target) => tokensYouHave(state, target, "storm") > 0 && target.usedActionIds.length > 0,
      ),
    choices: (state, _hero, target) => heroAt(state, target).usedActionIds,
    resolve: (state, _heroId, target, _paid, choice) => {
      const { id } = heroAt(state, target);
      if (!choice || !isRefreshChoice(choice)) {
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
    targets: (state, hero) => heroSight(state, hero).filter((position) => hasToken(state, position, "fire")),
    resolve: (state, _heroId, target) =>
      connectedTiles(state, target, "fire").reduce(
        (current, position) => shine(current, position, (unlit) => putTokens(unlit, position, "radiance", 1)),
        state,
      ),
  },
  blessedWater: {
    targets: (state, hero) =>
      heroSight(state, hero).filter(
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
      heroSight(state, hero).filter((position) => isFree(state, position) && hasToken(state, position, "earth")),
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
    movesYou: true,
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
      return findUnit(hit, unitId) ? push(hit, unitId, direction, 1, heroId).state : hit;
    },
  },
  guard: { sightless: true, targets: selfWithAtLeast("shield", 1), resolve: gain("blocking") },
  standGround: {
    sightless: true,
    targets: selfWithAtLeast("shield", 1),
    resolve: (state, heroId) => {
      const shielded = adjacentPositions(getUnit(state, heroId).position)
        .filter((position) => !isBoardWall(state, position))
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
      push(state, unitIdAt(state, target), directionFromUnit(state, heroId, target), paid, heroId).state,
  },
  shadowBlade: {
    movesYou: true,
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
      const { state: pushed, blocked } = push(state, unitId, directionFromUnit(state, heroId, target), 1, heroId);
      return blocked ? attack(pushed, heroId, [unitId], 2) : pushed;
    },
  },
  slidingShove: {
    cost: { type: "ice", count: 1 },
    targets: adjacentUnits,
    resolve: (state, heroId, target) => {
      const unitId = unitIdAt(state, target);
      const direction = directionFromUnit(state, heroId, target);
      let { state: current, blocked } = push(state, unitId, direction, 1, heroId);
      while (!blocked && isOnIce(current, unitId)) {
        ({ state: current, blocked } = push(current, unitId, direction, 1, heroId));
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
    movesYou: true,
    sightless: true,
    targets: (state, hero) => adjacentPositions(hero.position).filter((position) => isFree(state, position)),
    resolve: (state, heroId, target) => skulkAgainIfDark(walkTo(state, heroId, target), heroId),
  },
  sneak: {
    movesYou: true,
    cost: ONE_DARKNESS,
    targets: (state, hero) =>
      heroSight(state, hero).filter(
        (position) => isFree(state, position) && hasToken(state, position, "darkness"),
      ),
    resolve: (state, heroId, target) => teleport(state, heroId, target),
  },
  dustBomb: {
    cost: { type: "earth", count: 1 },
    targets: heroSight,
    resolve: (state, _heroId, target) => putTokens(state, target, "darkness", 1),
  },
  blind: {
    cost: { type: "darkness", count: "all" },
    targets: (state, hero) =>
      heroSight(state, hero).filter(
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
  elementalWalk: {
    movesYou: true,
    sightless: true,
    targets: (state, hero) => straightLineTiles(hero.position, 2, (position) => !isFree(state, position)),
    resolve: (state, heroId, target) =>
      walkTo(state, heroId, target, (current, position) => takeElements(current, heroId, position)),
  },
  absorb: {
    targets: (state, hero) =>
      heroSight(state, hero).some((position) => hasElement(state, position)) ? [hero.position] : [],
    resolve: (state, heroId) =>
      heroSight(state, getHero(state, heroId)).reduce(
        (current, position) => takeElements(current, heroId, position),
        state,
      ),
  },
  magicMissile: {
    targets: (state, hero) =>
      ELEMENTS.some((element) => tokensYouHave(state, hero, element) > 0) ? otherUnitsInSight(state, hero, () => true) : [],
    choices: (state, hero) => ELEMENTS.filter((element) => tokensYouHave(state, hero, element) > 0),
    resolve: (state, heroId, target, _paid, choice) => {
      if (!choice || !isTokenChoice(choice)) {
        throw new Error("Magic Missile needs an Element to pay.");
      }
      const paid = endStatusesWithoutTokens(payCost(state, heroId, { type: choice, count: 1 }).state);
      return gainTokens(checkpoint(paid, { kind: "pay" }), unitIdAt(paid, target), choice, 1);
    },
  },
  kindle: {
    targets: (state, hero) => eyesight(state, hero.position).filter((position) => !samePosition(position, hero.position)),
    resolve: (state, heroId, target) => {
      const { position } = getUnit(state, heroId);
      const direction = directionTo(position, target);
      return eyesight(state, position)
        .filter((tile) => !samePosition(tile, position) && samePosition(directionTo(position, tile), direction))
        .reduce((current, tile) => putTokens(current, tile, "fire", 1), state);
    },
  },
  spreadFire: {
    cost: ONE_FIRE,
    targets: (state, hero) => heroSight(state, hero).filter((position) => hasToken(state, position, "fire")),
    resolve: (state, _heroId, target) =>
      adjacentPositions(target)
        .filter((position) => !isBoardWall(state, position))
        .reduce((current, position) => putTokens(current, position, "fire", 1), state),
  },
  scorch: {
    cost: ONE_FIRE,
    targets: (state, hero) => otherUnitsInSight(state, hero, (target) => tokensYouHave(state, target, "fire") >= 3),
    resolve: (state, heroId, target) => {
      const unitId = unitIdAt(state, target);
      const scorched = attack(state, heroId, [unitId], 2);
      return findUnit(scorched, unitId)
        ? withoutTokensYouHave(scorched, unitId, "fire")
        : withoutTileTokens(scorched, target, "fire");
    },
  },
  searingFlame: {
    targets: (state, hero) =>
      otherUnitsInSight(
        state,
        hero,
        (target) => tokensYouHave(state, target, "fire") > 0 && tokensYouHave(state, target, "radiance") > 0,
      ),
    resolve: (state, heroId, target) => {
      const unit = getUnit(state, unitIdAt(state, target));
      const radiance = tokensYouHave(state, unit, "radiance");
      const darkened = gainTokens(withoutTokensYouHave(state, unit.id, "radiance"), unit.id, "darkness", radiance);
      return attack(gainStatus(darkened, unit.id, "blinded"), heroId, [unit.id], 1);
    },
  },
  steam: {
    cost: ONE_FIRE,
    targets: (state, hero) => heroSight(state, hero).filter((position) => hasToken(state, position, "ice")),
    resolve: (state, _heroId, target) => {
      const ice = countOf(tokensOnTile(state, target), "ice");
      return gainTileStatus(putTokens(withoutTileTokens(state, target, "ice"), target, "darkness", ice), target, "fog");
    },
  },
  fanTheFlames: {
    cost: { type: "storm", count: 1 },
    targets: (state, hero) =>
      heroSight(state, hero).filter((position) => tokensOn(state, position, "fire") > 0),
    resolve: (state, _heroId, target) => {
      const unit = unitAt(state, target);
      const tileDoubled = putTokens(state, target, "fire", countOf(tokensOnTile(state, target), "fire"));
      return unit ? gainTokens(tileDoubled, unit.id, "fire", countOf(unit.tokens, "fire")) : tileDoubled;
    },
  },
  blastOff: {
    movesYou: true,
    cost: { type: "fire", count: "all" },
    sightless: true,
    targets: blastOffLandings,
    resolve: (state, heroId, target) => walkTo(state, heroId, target),
  },
  fireball: {
    cost: { type: "fire", count: 3 },
    targets: (state, hero) => heroSight(state, hero).filter((position) => hasMonsterAround(state, position)),
    resolve: (state, heroId, target) => attackMonstersOn(state, heroId, [target, ...adjacentPositions(target)], 1),
  },
  tailwind: {
    cost: ONE_STORM,
    targets: (state, hero) => visibleHeroes(state, hero, () => true),
    resolve: (state, _heroId, target, paid) => {
      const { id } = heroAt(state, target);
      return gainStatus(gainTokens(state, id, "storm", paid), id, "hasted");
    },
  },
  closedCircuit: {
    sightless: true,
    targets: (state, hero) =>
      linesFrom(state, hero.position).filter(
        (position) => hasToken(state, position, "earth") && circuitEnds(state, hero, position).length > 0,
      ),
    choices: (state, hero, target) => circuitEnds(state, hero, target),
    resolve: (state, heroId, target, _paid, choice) => {
      const { position } = getUnit(state, heroId);
      const otherEnd = tileChoice(choice, "Closed Circuit");
      return [position, ...tilesBetween(position, target), ...tilesBetween(position, otherEnd)].reduce(
        (current, tile) => putTokens(current, tile, "storm", 1),
        state,
      );
    },
  },
  strongWind: {
    cost: ONE_STORM,
    targets: (state, hero) =>
      heroSight(state, hero).filter(
        (position) => unitAt(state, position) && freeTilesAround(state, position).length > 0,
      ),
    choices: (state, _hero, target) => freeTilesAround(state, target),
    resolve: (state, heroId, target, _paid, choice) => {
      const destination = tileChoice(choice, "Strong Wind");
      return push(state, unitIdAt(state, target), directionTo(target, destination), 1, heroId).state;
    },
  },
  electrocute: {
    cost: ONE_STORM,
    targets: (state, hero) =>
      heroSight(state, hero).filter((position) => isElectrocutable(state, position)),
    resolve: (state, _heroId, target) => electrocuteChain(state, target),
  },
  teleport: {
    movesYou: true,
    sightless: true,
    targets: (state, hero) =>
      connectedTiles(state, hero.position, "storm").filter((position) => isFree(state, position)),
    resolve: (state, heroId, target) => teleport(state, heroId, target),
  },
  stormCloud: {
    cost: ONE_STORM,
    targets: (state, hero) =>
      heroSight(state, hero).filter((position) => tokensOn(state, position, "darkness") > 0),
    resolve: (state, _heroId, target) => putTokens(putTokens(state, target, "ice", 1), target, "storm", 1),
  },
  overcharge: {
    cost: ONE_STORM,
    extraCost: ONE_FIRE,
    targets: (state, hero) => visibleHeroes(state, hero, (target) => tokensYouHave(state, target, "storm") >= 3),
    choices: overchargeRefreshes,
    resolve: (state, _heroId, target, _paid, choice) => {
      const { id } = heroAt(state, target);
      const blasted = overchargeBlast(state, target);
      const killed = blasted.monsters.length < state.monsters.length;
      return killed && choice && isRefreshChoice(choice) ? refreshAction(blasted, id, choice) : blasted;
    },
  },
  scrying: { cost: ONE_ICE, sightless: true, targets: selfWithAtLeast("ice", 2), resolve: gain("scrying") },
  frostWalk: {
    movesYou: true,
    sightless: true,
    targets: (state, hero) => straightLineTiles(hero.position, 2, (position) => !isFree(state, position)),
    resolve: frostWalk,
  },
  chill: { targets: heroSight, resolve: chill },
  flashFreeze: {
    cost: { type: "ice", count: 2 },
    targets: (state, hero) => unitsWithAtLeast(state, hero, "ice", 3),
    resolve: (state, _heroId, target) => gainStatus(state, unitIdAt(state, target), "frozen"),
  },
  freezeGround: {
    cost: { type: "earth", count: 1 },
    extraCost: ONE_ICE,
    targets: (state, hero) => heroSight(state, hero).filter((position) => hasToken(state, position, "ice")),
    resolve: (state, _heroId, target) =>
      connectedTiles(state, target, "ice").reduce((current, position) => gainTileStatus(current, position, "slippery"), state),
  },
  waterStream: {
    cost: { type: "ice", count: "all" },
    targets: (state, hero) =>
      heroSight(state, hero).filter(
        (position) => hasToken(state, position, "ice") && streamTargets(state, position).length > 0,
      ),
    choices: (state, _hero, target) => streamTargets(state, target),
    resolve: (state, heroId, target, paid, choice) => {
      const pushed = tileChoice(choice, "Water Stream");
      return push(state, unitIdAt(state, pushed), directionTo(target, pushed), paid, heroId).state;
    },
  },
  embrittle: {
    cost: ONE_ICE,
    targets: (state, hero) => unitsWithAtLeast(state, hero, "ice", 1, isMonster),
    resolve: (state, _heroId, target) => gainStatus(state, unitIdAt(state, target), "brittle"),
  },
  shapeEarth: {
    cost: ONE_EARTH,
    targets: (state, hero) => heroSight(state, hero).filter((position) => isFree(state, position)),
    resolve: (state, _heroId, target, paid) => gainTileStatus(putTokens(state, target, "earth", paid), target, "wall"),
  },
  root: {
    cost: ONE_EARTH,
    targets: (state, hero) => unitsWithAtLeast(state, hero, "earth", 1),
    resolve: (state, _heroId, target) => gainStatus(state, unitIdAt(state, target), "rooted"),
  },
  ironSkin: {
    cost: { type: "earth", count: "all" },
    targets: (state, hero) => visibleHeroes(state, hero, () => true),
    resolve: (state, _heroId, target, paid) => {
      const { id } = heroAt(state, target);
      const armoured = gainTokens(gainTokens(state, id, "earth", 1), id, "shield", paid);
      return gainStatus(gainStatus(armoured, id, "rooted"), id, "blocking");
    },
  },
  excavate: {
    sightless: true,
    targets: (state, hero) => (excavatedEarth(state, hero.position) > 0 ? [hero.position] : []),
    resolve: (state, _heroId, target) => putTokens(state, target, "earth", excavatedEarth(state, target)),
  },
  stomp: {
    cost: ONE_EARTH,
    sightless: true,
    targets: stompTargets,
    resolve: stomp,
  },
  petrify: {
    cost: ONE_EARTH,
    targets: (state, hero) => otherUnitsInSight(state, hero, (unit) => canBePetrified(state, unit)),
    resolve: (state, _heroId, target) => petrify(state, target),
  },
  tremorSense: { cost: ONE_EARTH, sightless: true, targets: selfWithAtLeast("earth", 2), resolve: gain("tremorSense") },
};

export function actionTargets(state: PuzzleState, hero: Hero, actionId: ActionId): Position[] {
  const { sightless, targets } = ACTION_RULES[actionId];
  if (sightless) {
    return targets(state, hero);
  }
  const seen = heroSight(state, hero);
  return targets(state, hero).filter((target) => seen.some((position) => samePosition(position, target)));
}

export function slaysAlly(state: PuzzleState, heroId: string, actionId: ActionId, target: Position) {
  const failure = tryPerformAction(state, heroId, actionId, target)?.failure;
  return failure !== undefined && "attackerId" in failure;
}

export function actionChoices(
  state: PuzzleState,
  heroId: string,
  actionId: ActionId,
  target: Position,
): ActionChoice[] | undefined {
  const choices = ACTION_RULES[actionId].choices?.(state, getHero(state, heroId), target);
  return choices && choices.length > 0 ? choices : undefined;
}

export type Availability = "ready" | "failed" | "frozen" | "rooted" | "used" | "cannotPay" | "noTarget";

export function actionAvailability(state: PuzzleState, hero: Hero, actionId: ActionId): Availability {
  const { cost, extraCost, movesYou } = ACTION_RULES[actionId];
  if (state.failure) {
    return "failed";
  }
  if (hasStatus(hero, "frozen")) {
    return "frozen";
  }
  if (movesYou && hasStatus(hero, "rooted")) {
    return "rooted";
  }
  if (hero.usedActionIds.includes(actionId)) {
    return "used";
  }
  if ((cost && !canPay(state, hero, cost)) || (extraCost && !canPay(state, hero, extraCost))) {
    return "cannotPay";
  }
  return actionTargets(state, hero, actionId).length > 0 ? "ready" : "noTarget";
}

export function isActionAvailable(state: PuzzleState, hero: Hero, actionId: ActionId) {
  return actionAvailability(state, hero, actionId) === "ready";
}

function payActionCosts(state: PuzzleState, heroId: string, { cost, extraCost }: ActionRule): Payment {
  const { state: paidState, paid } = cost ? payCost(state, heroId, cost) : { state, paid: 0 };
  const fullyPaid = extraCost ? payCost(paidState, heroId, extraCost).state : paidState;
  return { state: endStatusesWithoutTokens(fullyPaid), paid };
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
  choice?: ActionChoice,
) {
  const performed = tryPerformAction(state, heroId, actionId, target, choice);
  if (!performed) {
    throw new Error(`"${heroId}" cannot use ${actionId} on ${target.column},${target.row}${choice ? ` (${choiceKey(choice)})` : ""}.`);
  }
  return performed;
}

export function tryPerformAction(
  state: PuzzleState,
  heroId: string,
  actionId: ActionId,
  target: Position,
  choice?: ActionChoice,
): PuzzleState | undefined {
  const hero = state.heroes.find((candidate) => candidate.id === heroId);
  if (
    !hero ||
    !isActionAvailable(state, hero, actionId) ||
    !actionTargets(state, hero, actionId).some((candidate) => samePosition(candidate, target))
  ) {
    return undefined;
  }
  const choices = actionChoices(state, heroId, actionId, target);
  if (choices && (!choice || !choices.some((option) => sameChoice(option, choice)))) {
    return undefined;
  }
  const rule = ACTION_RULES[actionId];
  const started = startAttacking(startWatching(markUsed(state, heroId, actionId)));
  const { state: settled, paid } = payActionCosts(started, heroId, rule);
  const paidState = rule.cost ? checkpoint(settled, { kind: "pay" }) : settled;
  const attacked = finishAttacking(rule.resolve(paidState, heroId, target, paid, choice), heroId);
  const resolved = overwatch(endStatusesWithoutTokens(attacked));
  return stopWatching(overwatch(endStatusesWithoutTokens(spew(evade(resolved, heroId)))));
}

export function performActionSteps(
  state: PuzzleState,
  heroId: string,
  actionId: ActionId,
  target: Position,
  choice?: ActionChoice,
) {
  return recordSteps(() => performAction(state, heroId, actionId, target, choice));
}
