import { adjacentPositions, samePosition, type Position } from "./board";
import { canPay, payCost, tokensYouHave, type Cost } from "./costs";
import type { Hero } from "./heroes";
import type { Monster } from "./monsters";
import {
  getHero,
  setTileTokens,
  tokensOnTile,
  unitAt,
  visibleTiles,
  type Failure,
  type PuzzleState,
} from "./puzzle";
import { endStatusesWithoutTokens, hasStatus, type MonsterStatusId, type TileStatusId } from "./statuses";
import { checkpoint } from "./steps";
import { TERMS } from "./terms";
import { addCount, countOf } from "./tokens";

export type HarmResult = { state: PuzzleState; failed: boolean };

type Hit = { monsterId: string; amount: number };

type StrikingGimmick = "retaliate" | "overwatch";

const ONE_SHIELD: Cost = { type: "shield", count: 1 };
const ALL_RADIANCE: Cost = { type: "radiance", count: "all" };
const FIRE_BURST_DAMAGE = 3;
const NOCTURNAL_BURN_PER_RADIANCE = 3;
const STRIKE_COSTS: Record<StrikingGimmick, Cost> = {
  retaliate: { type: "sword", count: 1 },
  overwatch: { type: "arrow", count: 1 },
};

function isNextTo(position: Position) {
  return (unit: { position: Position }) =>
    adjacentPositions(position).some((neighbour) => samePosition(neighbour, unit.position));
}

function isWarded(state: PuzzleState, monster: Monster) {
  return state.monsters.some(
    (shaman) => shaman.id !== monster.id && canReact(shaman, "spiritWard") && isNextTo(shaman.position)(monster),
  );
}

function damageTaken(state: PuzzleState, monster: Monster, amount: number) {
  if (hasStatus(monster, "frozen") || isWarded(state, monster)) {
    return 0;
  }
  return hasStatus(monster, "brittle") ? amount + 1 : amount;
}

function withSharedShocks(state: PuzzleState, hits: Hit[]): Hit[] {
  const electrocuted = state.monsters.filter((monster) => hasStatus(monster, "electrocuted"));
  const shocks = hits.flatMap(({ monsterId, amount }) => {
    const source = electrocuted.find(({ id }) => id === monsterId);
    const shared = source ? damageTaken(state, source, amount) : 0;
    return shared > 0
      ? electrocuted.filter(({ id }) => id !== monsterId).map(({ id }) => ({ monsterId: id, amount: shared }))
      : [];
  });
  return [...hits, ...shocks];
}

type Damaged = { state: PuzzleState; died: Monster[]; damagedIds: string[] };

function damageMonsters(state: PuzzleState, directHits: Hit[]): Damaged {
  const hits = withSharedShocks(state, directHits);
  const damageTo = (monster: Monster) =>
    hits
      .filter((hit) => hit.monsterId === monster.id)
      .reduce((total, hit) => total + damageTaken(state, monster, hit.amount), 0);
  const hit = state.monsters.map((monster) => ({ ...monster, hp: monster.hp - damageTo(monster) }));
  return {
    state: { ...state, monsters: hit.filter((monster) => monster.hp > 0) },
    died: state.monsters.filter((monster) => damageTo(monster) >= monster.hp),
    damagedIds: state.monsters.filter((monster) => damageTo(monster) > 0).map(({ id }) => id),
  };
}

export function harmedBy(state: PuzzleState, failure: Failure) {
  if ("gimmick" in failure) {
    return `${failure.monsterName}'s ${TERMS[failure.gimmick].name}`;
  }
  return "hazard" in failure ? TERMS[failure.hazard].name : getHero(state, failure.attackerId).name;
}

export function harmHeroByHazard(state: PuzzleState, heroId: string, hazard: TileStatusId): PuzzleState {
  const { state: harmed, failed } = harmHero(state, heroId);
  const struck = failed && !harmed.failure ? { ...harmed, failure: { heroId, hazard } } : harmed;
  return checkpoint(struck, { kind: "effect" });
}

function failedBy(state: PuzzleState, heroId: string, monster: Monster, gimmick: MonsterStatusId): PuzzleState {
  return state.failure ? state : { ...state, failure: { heroId, monsterName: monster.name, gimmick } };
}

function harmHeroBy(state: PuzzleState, heroId: string, monster: Monster, gimmick: MonsterStatusId): PuzzleState {
  const { state: harmed, failed } = harmHero(state, heroId);
  return failed ? failedBy(harmed, heroId, monster, gimmick) : harmed;
}

function fireBurst(state: PuzzleState, imp: Monster): PuzzleState {
  if (!hasStatus(imp, "fireBurst")) {
    return state;
  }
  const isAround = isNextTo(imp.position);
  const hits = state.monsters.filter(isAround).map(({ id }) => ({ monsterId: id, amount: FIRE_BURST_DAMAGE }));
  const { state: burnt, died } = damageMonsters(state, hits);
  const harmed = state.heroes
    .filter(isAround)
    .reduce((current, hero) => harmHeroBy(current, hero.id, imp, "fireBurst"), burnt);
  return burstDeaths(checkpoint(harmed, { kind: "burst", position: imp.position }), died);
}

function burstDeaths(state: PuzzleState, died: Monster[]): PuzzleState {
  return died.reduce(fireBurst, state);
}

export function slay(state: PuzzleState, monsterId: string): PuzzleState {
  const monster = currentMonster(state, monsterId);
  if (!monster) {
    throw new Error(`No monster "${monsterId}" to slay.`);
  }
  const slain = { ...state, monsters: state.monsters.filter(({ id }) => id !== monsterId) };
  return fireBurst(checkpoint(slain, { kind: "attack" }), monster);
}

export function burnNocturnal(state: PuzzleState, monsterId: string, radiance: number): PuzzleState {
  const monster = currentMonster(state, monsterId);
  return monster && radiance > 0 && hasStatus(monster, "nocturnal")
    ? damage(state, monsterId, radiance * NOCTURNAL_BURN_PER_RADIANCE)
    : state;
}

export function damage(state: PuzzleState, monsterId: string, amount: number): PuzzleState {
  const { state: damaged, died } = damageMonsters(state, [{ monsterId, amount }]);
  return burstDeaths(checkpoint(damaged, { kind: "attack" }), died);
}

function strike(state: PuzzleState, monster: Monster, heroId: string, gimmick: StrikingGimmick): PuzzleState {
  const cost = STRIKE_COSTS[gimmick];
  if (!canPay(state, monster, cost)) {
    return state;
  }
  const paid = payCost(state, monster.id, cost).state;
  const target = getHero(paid, heroId).position;
  const harmed = harmHeroBy(paid, heroId, monster, gimmick);
  return checkpoint(endStatusesWithoutTokens(harmed), { kind: "strike", unitId: monster.id, target });
}

function sees(state: PuzzleState, monster: Monster, position: Position) {
  return (
    !hasStatus(monster, "blinded") && visibleTiles(state, monster.position).some((seen) => samePosition(seen, position))
  );
}

function currentMonster(state: PuzzleState, monsterId: string) {
  return state.monsters.find((monster) => monster.id === monsterId);
}

function retaliate(state: PuzzleState, monsterId: string, attackerId: string): PuzzleState {
  const ogre = currentMonster(state, monsterId);
  if (!ogre || !canReact(ogre, "retaliate")) {
    return state;
  }
  const attacker = getHero(state, attackerId);
  return isNextTo(ogre.position)(attacker) && sees(state, ogre, attacker.position)
    ? strike(state, ogre, attackerId, "retaliate")
    : state;
}

type Sighting = { goblinId: string; heroId: string };

const sightingKey = ({ goblinId, heroId }: Sighting) => `${goblinId}>${heroId}`;

function canReact(monster: Monster, gimmick: MonsterStatusId) {
  return hasStatus(monster, gimmick) && !hasStatus(monster, "frozen");
}

function spots(state: PuzzleState, goblin: Monster, hero: Hero) {
  return (
    canReact(goblin, "overwatch") &&
    tokensYouHave(state, hero, "radiance") > 0 &&
    sees(state, goblin, hero.position)
  );
}

function sightingsOf(state: PuzzleState): Sighting[] {
  return state.monsters.flatMap((goblin) =>
    state.heroes.filter((hero) => spots(state, goblin, hero)).map((hero) => ({ goblinId: goblin.id, heroId: hero.id })),
  );
}

export function startWatching(state: PuzzleState): PuzzleState {
  return { ...state, sightings: sightingsOf(state).map(sightingKey) };
}

export function stopWatching(state: PuzzleState): PuzzleState {
  const watched = { ...state };
  delete watched.sightings;
  return watched;
}

// Outside an action nobody recorded who was already spotted, so only the entering hero counts as newly spotted.
export function overwatch(state: PuzzleState, enteredHeroId?: string): PuzzleState {
  const known = state.sightings;
  const isNew = (sighting: Sighting) =>
    sighting.heroId === enteredHeroId || (known !== undefined && !known.includes(sightingKey(sighting)));
  const shot = sightingsOf(state)
    .filter(isNew)
    .reduce((current, { goblinId, heroId }) => {
      const goblin = currentMonster(current, goblinId);
      return goblin && spots(current, goblin, getHero(current, heroId))
        ? strike(current, goblin, heroId, "overwatch")
        : current;
    }, state);
  return known === undefined ? shot : startWatching(shot);
}

function strikeAlly(state: PuzzleState, attackerId: string, allyId: string): PuzzleState {
  const target = getHero(state, allyId).position;
  const { state: harmed, failed } = harmHero(state, allyId);
  const struck = failed && !harmed.failure ? { ...harmed, failure: { heroId: allyId, attackerId } } : harmed;
  return checkpoint(struck, { kind: "strike", unitId: attackerId, target });
}

export function startAttacking(state: PuzzleState): PuzzleState {
  return { ...state, actionAttack: { hitIds: [] } };
}

export function finishAttacking(state: PuzzleState, attackerId: string): PuzzleState {
  const hitIds = state.actionAttack?.hitIds ?? [];
  const finished = { ...state };
  delete finished.actionAttack;
  return finished.monsters
    .filter(({ id }) => hitIds.includes(id))
    .reduce((current, { id }) => retaliate(current, id, attackerId), finished);
}

function recordHits(state: PuzzleState, holy: boolean, hitIds: string[]): PuzzleState {
  const known = state.actionAttack?.hitIds ?? [];
  return { ...state, actionAttack: { holy, hitIds: [...known, ...hitIds.filter((id) => !known.includes(id))] } };
}

// Within an action every hit is one attack: Holy is decided and paid at the first hit, Retaliate waits for finishAttacking.
export function attack(state: PuzzleState, attackerId: string, targetIds: string[], amount: number): PuzzleState {
  if (targetIds.length === 0) {
    return state;
  }
  const settled = endStatusesWithoutTokens(state);
  const attacker = getHero(settled, attackerId);
  const inAction = settled.actionAttack !== undefined;
  const firstHit = settled.actionAttack?.holy === undefined;
  const holy = settled.actionAttack?.holy ?? hasStatus(attacker, "holy");
  const flamingBlade = hasStatus(attacker, "flamingBlade");
  const struck = settled.heroes
    .filter((hero) => targetIds.includes(hero.id))
    .reduce((current, ally) => strikeAlly(current, attackerId, ally.id), settled);
  const targets = struck.monsters.filter((monster) => targetIds.includes(monster.id));
  const hits = targets.map((monster) => {
    const extra = flamingBlade ? tokensYouHave(struck, monster, "fire") : 0;
    return { monsterId: monster.id, amount: (amount + extra) * (holy ? 2 : 1) };
  });
  const { state: damaged, died, damagedIds } = damageMonsters(struck, hits);
  const paid = holy && firstHit ? endStatusesWithoutTokens(payCost(damaged, attackerId, ALL_RADIANCE).state) : damaged;
  const isHurtSurvivor = (monster: Monster) => damagedIds.includes(monster.id) && !died.includes(monster);
  const survivorIds = targets.filter(isHurtSurvivor).map(({ id }) => id);
  const recorded = inAction ? recordHits(paid, holy, survivorIds) : paid;
  return struck.monsters.reduce((current, monster) => {
    if (died.includes(monster)) {
      return fireBurst(current, monster);
    }
    return survivorIds.includes(monster.id) && !inAction ? retaliate(current, monster.id, attackerId) : current;
  }, targets.length > 0 ? checkpoint(recorded, { kind: "attack" }) : recorded);
}

function coveredByBlockingArea(state: PuzzleState, heroId: string) {
  const { position } = getHero(state, heroId);
  return (
    countOf(tokensOnTile(state, position), "shield") > 0 &&
    adjacentPositions(position).some((neighbour) => {
      const unit = unitAt(state, neighbour);
      return unit !== undefined && hasStatus(unit, "blockingArea");
    })
  );
}

export function harmHero(state: PuzzleState, heroId: string): HarmResult {
  const hero = getHero(state, heroId);
  if (hasStatus(hero, "frozen")) {
    return { state, failed: false };
  }
  const blocking = hasStatus(hero, "blocking") || hasStatus(hero, "blockingArea");
  if (blocking && canPay(state, hero, ONE_SHIELD)) {
    return { state: endStatusesWithoutTokens(payCost(state, heroId, ONE_SHIELD).state), failed: false };
  }
  if (coveredByBlockingArea(state, heroId)) {
    const tileTokens = tokensOnTile(state, hero.position);
    const shielded = setTileTokens(state, hero.position, addCount(tileTokens, "shield", -1));
    return { state: endStatusesWithoutTokens(shielded), failed: false };
  }
  return { state, failed: true };
}
