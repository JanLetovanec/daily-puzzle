import {
  ROOK_DIRECTIONS,
  adjacentPositions,
  allPositions,
  distanceBetween,
  isOnBoard,
  samePosition,
  step,
  type Position,
} from "../board";
import { tokensYouHave } from "../costs";
import { ACTION_RULES } from "../actions";
import type { ActionId, Hero, HeroClass } from "../heroes";
import {
  changeTileTokens,
  hasWall,
  monsterId,
  placePiece,
  placedMonsterAt,
  puzzleFromLevel,
  settledLevel,
  type Level,
  type PlacedHero,
} from "../level";
import { MONSTER_TEMPLATES } from "../monsters";
import { isFree, isHero, isOpen, monsterAt, tokensOnTile, unitAt, visibleTiles, type PuzzleState } from "../puzzle";
import type { MonsterStatusId } from "../statuses";
import { countOf } from "../tokens";
import {
  MONSTER_KINDS,
  editableMonsters,
  freePositions,
  isTaken,
  rayFrom,
  withHeroTokens,
  withMonsterAt,
  withMonsterKind,
  withMonsterMoved,
  type Edits,
} from "./boardEdits";
import { ACTION_TRAITS } from "./feasibility";
import { applyMove, type Move } from "./moves";
import { pick } from "./random";
import { isInDirection, playedAsStep, stepMoves, type SequenceStep } from "./sequence";

export type Setup = () => Level | undefined;

type LevelEdit = (level: Level) => Level | undefined;

type StuckStep = { raw: Level; before: PuzzleState; edits: Edits; hero: Hero; heroAtStart: PlacedHero };

type TargetEdits = (stuck: StuckStep, aim: Position) => LevelEdit[];

const HARMFUL_GIMMICKS: ReadonlySet<MonsterStatusId> = new Set(["overwatch", "retaliate", "fireBurst"]);
const HARMFUL_KINDS = MONSTER_KINDS.filter((kind) => HARMFUL_GIMMICKS.has(MONSTER_TEMPLATES[kind].gimmick));
const THREAT_HERO_RADIUS = 2;
const DARKNESS_AMOUNTS = [1, 2, 3];
// One Storm pays for Zap, the other keeps the chain linked through the zapper's tile.
const ZAPPER_TILE_STORM = 2;

type HallowedPlan = { level: Level; edits: Edits; priestClass: HeroClass; priestShift: Position; aims: Position[] };

const unchanged: LevelEdit = (level) => level;

export function stateBefore(raw: Level, line: Move[], index: number) {
  return line.slice(0, index).reduce(applyMove, puzzleFromLevel(raw));
}

function heroFor<Placed extends Pick<SequenceStep, "heroClass">>(
  { heroes }: { heroes: Placed[] },
  { heroClass }: Pick<SequenceStep, "heroClass">,
) {
  return heroes.find((hero) => hero.heroClass === heroClass);
}

function aimsOf({ direction }: SequenceStep) {
  return direction ? [direction] : ROOK_DIRECTIONS;
}

function both(first: LevelEdit, second: LevelEdit): LevelEdit {
  return (level) => {
    const once = first(level);
    return once && second(once);
  };
}

function withHeroAt(level: Level, heroClass: HeroClass, position: Position): Level {
  return { ...level, heroes: level.heroes.map((hero) => (hero.heroClass === heroClass ? { ...hero, position } : hero)) };
}

function withEarthOn(level: Level, position: Position) {
  return countOf(tokensOnTile(level, position), "earth") > 0 ? level : changeTileTokens(level, position, "earth", 1);
}

function withMonsterOn(level: Level, edits: Edits, position: Position) {
  if (placedMonsterAt(level, position)) {
    return level;
  }
  return isTaken(level, position) ? undefined : withMonsterAt(level, edits, position);
}

function withPriestLinedUp(level: Level, hallowed: Position, { edits, priestClass, priestShift, aims }: HallowedPlan) {
  const priest = level.heroes.find(({ heroClass }) => heroClass === priestClass);
  const starts = aims
    .flatMap((aim) => rayFrom(hallowed, { column: -aim.column, row: -aim.row }))
    .map(({ column, row }) => ({ column: column - priestShift.column, row: row - priestShift.row }))
    .filter((start) => isOnBoard(start) && !isTaken(level, start));
  const start = pick(edits.random, starts);
  if (!priest || !start || isTaken(edits.base, priest.position)) {
    return undefined;
  }
  return withHeroAt(level, priestClass, start);
}

function pushOntoHallowed(plan: HallowedPlan, priestThen: Position, target: Position, hallowed: Position): Setup {
  return () => {
    const prepared = withMonsterOn(withEarthOn(plan.level, hallowed), plan.edits, target);
    const isLinedUp = plan.aims.some((aim) => isInDirection(priestThen, hallowed, aim));
    return prepared && (isLinedUp ? prepared : withPriestLinedUp(prepared, hallowed, plan));
  };
}

export function hallowedGroundSetups(raw: Level, steps: SequenceStep[], line: Move[], edits: Edits): Setup[] {
  const hallowedAt = steps.findIndex(({ actionId }) => actionId === "hallowedGround");
  if (hallowedAt === -1 || line.length < hallowedAt) {
    return [];
  }
  const hallowedStep = steps[hallowedAt];
  const priestThen = heroFor(stateBefore(raw, line, hallowedAt), hallowedStep);
  const priestAtStart = heroFor(raw, hallowedStep);
  if (!priestThen || !priestAtStart) {
    return [];
  }
  const plan: HallowedPlan = {
    level: raw,
    edits,
    priestClass: hallowedStep.heroClass,
    priestShift: {
      column: priestThen.position.column - priestAtStart.position.column,
      row: priestThen.position.row - priestAtStart.position.row,
    },
    aims: aimsOf(hallowedStep),
  };
  return steps.flatMap((pushStep, index) => {
    const pusher =
      index > hallowedAt && index <= line.length && ACTION_TRAITS[pushStep.actionId].pushes
        ? heroFor(stateBefore(raw, line, index), pushStep)
        : undefined;
    if (!pusher) {
      return [];
    }
    return aimsOf(pushStep).flatMap((aim) =>
      rayFrom(pusher.position, aim).flatMap((target) => {
        const hallowed = step(target, aim);
        return isOnBoard(hallowed) && !isTaken(raw, hallowed)
          ? [pushOntoHallowed(plan, priestThen.position, target, hallowed)]
          : [];
      }),
    );
  });
}

function replayedTo(level: Level, steps: SequenceStep[], line: Move[]) {
  return line.reduce<PuzzleState | undefined>(
    (state, move, index) => (state && !state.failure ? playedAsStep(state, steps[index], move) : undefined),
    puzzleFromLevel(level),
  );
}

function monsterOn({ raw, before, edits }: StuckStep, target: Position): LevelEdit[] {
  if (monsterAt(before, target)) {
    return [unchanged];
  }
  if (!isFree(before, target) || isTaken(raw, target)) {
    return [];
  }
  const movable = pick(edits.random, editableMonsters(raw, edits));
  return [
    (level) => withMonsterAt(level, edits, target),
    ...(movable ? [(level: Level) => withMonsterMoved(level, movable, target)] : []),
  ];
}

function sightedTiles({ before, hero }: StuckStep, aim: Position) {
  return visibleTiles(before, hero.position).filter((position) => isInDirection(hero.position, position, aim));
}

function bladeVictims(stuck: StuckStep, aim: Position) {
  const target = step(stuck.hero.position, aim);
  return isFree(stuck.before, step(target, aim)) ? monsterOn(stuck, target) : [];
}

function adjacentVictims(stuck: StuckStep, aim: Position) {
  return monsterOn(stuck, step(stuck.hero.position, aim));
}

function sightedVictims(stuck: StuckStep, aim: Position) {
  const target = pick(stuck.edits.random, sightedTiles(stuck, aim));
  return target ? monsterOn(stuck, target) : [];
}

function darkHideouts(stuck: StuckStep, aim: Position): LevelEdit[] {
  const { raw, before, edits } = stuck;
  const free = sightedTiles(stuck, aim).filter((position) => isFree(before, position) && !isTaken(raw, position));
  const hideout = pick(edits.random, free);
  return hideout ? [(level) => changeTileTokens(level, hideout, "darkness", 1)] : [];
}

function flankPartners({ raw, before, edits, hero }: StuckStep, beyond: Position): LevelEdit[] {
  const standing = unitAt(before, beyond);
  if (standing || !isOpen(before, beyond)) {
    return standing && isHero(standing) ? [unchanged] : [];
  }
  return before.heroes.flatMap((partner) => {
    const atStart = heroFor(raw, partner);
    if (partner.id === hero.id || !atStart || isTaken(edits.base, atStart.position)) {
      return [];
    }
    const start = {
      column: beyond.column - (partner.position.column - atStart.position.column),
      row: beyond.row - (partner.position.row - atStart.position.row),
    };
    return isOnBoard(start)
      ? [(level: Level) => (isTaken(level, start) ? undefined : withHeroAt(level, partner.heroClass, start))]
      : [];
  });
}

function flankVictims(stuck: StuckStep, aim: Position) {
  const target = step(stuck.hero.position, aim);
  const partners = flankPartners(stuck, step(target, aim));
  return monsterOn(stuck, target).flatMap((victim) => partners.map((partner) => both(victim, partner)));
}

const STUCK_STEP_TARGETS: Partial<Record<ActionId, TargetEdits>> = {
  shadowBlade: bladeVictims,
  backstab: adjacentVictims,
  blind: sightedVictims,
  sneak: darkHideouts,
  flank: flankVictims,
};

function darknessPayments({ before, edits, hero, heroAtStart }: StuckStep): LevelEdit[] {
  if (tokensYouHave(before, hero, "darkness") > 0) {
    return [unchanged];
  }
  return [
    ...DARKNESS_AMOUNTS.map((amount) => (level: Level) => changeTileTokens(level, hero.position, "darkness", amount)),
    (level) => withHeroTokens(level, edits, heroAtStart.position, "darkness", 1),
  ];
}

export function stuckStepSetups(raw: Level, steps: SequenceStep[], line: Move[], edits: Edits): Setup[] {
  const stuckStep = steps.at(line.length);
  const targets = stuckStep && STUCK_STEP_TARGETS[stuckStep.actionId];
  if (!stuckStep || !targets) {
    return [];
  }
  const before = stateBefore(raw, line, line.length);
  const hero = heroFor(before, stuckStep);
  const heroAtStart = heroFor(raw, stuckStep);
  if (!hero || !heroAtStart) {
    return [];
  }
  const stuck: StuckStep = { raw, before, edits, hero, heroAtStart };
  const payments = ACTION_RULES[stuckStep.actionId].cost?.type === "darkness" ? darknessPayments(stuck) : [unchanged];
  const isReady = (level: Level) => {
    const state = replayedTo(level, steps, line);
    return state !== undefined && stepMoves(state, stuckStep).length > 0;
  };
  return aimsOf(stuckStep)
    .flatMap((aim) => targets(stuck, aim))
    .flatMap((target) =>
      payments.map((pay) => () => {
        const edited = both(target, pay)(raw);
        const prepared = edited && settledLevel(edited);
        return prepared && isReady(prepared) ? prepared : undefined;
      }),
    );
}

export function threatSetups(raw: Level, steps: SequenceStep[], line: Move[], index: number, edits: Edits): Setup[] {
  const hero = heroFor(stateBefore(raw, line, index), steps[index]);
  const target = line.at(index)?.target;
  if (!hero) {
    return [];
  }
  const near = allPositions().filter(
    (position) =>
      distanceBetween(position, hero.position) <= THREAT_HERO_RADIUS ||
      (target !== undefined && distanceBetween(position, target) <= 1),
  );
  const swaps = editableMonsters(raw, edits).flatMap((monster) =>
    HARMFUL_KINDS.filter((kind) => kind !== monster.kind).map((kind) => () => withMonsterKind(raw, monster, kind, edits.random)),
  );
  const additions = freePositions(raw, near).flatMap((position) =>
    HARMFUL_KINDS.map((kind) => () => withMonsterAt(raw, edits, position, kind)),
  );
  return [...swaps, ...additions];
}

export function lastBlowSetups(raw: Level, steps: SequenceStep[], line: Move[], edits: Edits): Setup[] {
  const last = line.at(-1);
  const hero = last && heroFor(stateBefore(raw, line, line.length - 1), steps[line.length - 1]);
  if (!last || !hero) {
    return [];
  }
  const around = allPositions().filter(
    (position) => distanceBetween(position, last.target) <= 1 || distanceBetween(position, hero.position) <= 1,
  );
  return freePositions(raw, around).flatMap((position) => [
    () => placePiece(raw, { kind: "wall" }, position),
    () => withMonsterAt(raw, edits, position),
  ]);
}

function breakingSurvivors(raw: Level, steps: SequenceStep[], line: Move[], end: PuzzleState) {
  return end.monsters.filter(({ id, hp }) => {
    const placed = raw.monsters.find((monster) => monsterId(monster) === id);
    const taken = placed ? placed.hp - hp : 0;
    const lowered = raw.monsters.flatMap((monster) =>
      monster !== placed ? [monster] : taken > 0 ? [{ ...monster, hp: taken }] : [],
    );
    return replayedTo({ ...raw, monsters: lowered }, steps, line) === undefined;
  });
}

function isStormable(raw: Level, position: Position) {
  return !hasWall(raw, position) && countOf(tokensOnTile(raw, position), "earth") === 0;
}

function positionKey({ column, row }: Position) {
  return `${column},${row}`;
}

function stormPathTo(raw: Level, chain: Position[], goal: Position): Position[] | undefined {
  const cameFrom = new Map<string, Position | undefined>(chain.map((tile) => [positionKey(tile), undefined]));
  const queue = [...chain];
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    if (samePosition(current, goal)) {
      const path: Position[] = [];
      for (let tile: Position | undefined = current; tile; tile = cameFrom.get(positionKey(tile))) {
        path.push(tile);
      }
      return path;
    }
    const next = adjacentPositions(current).filter((tile) => isStormable(raw, tile) && !cameFrom.has(positionKey(tile)));
    for (const tile of next) {
      cameFrom.set(positionKey(tile), current);
      queue.push(tile);
    }
  }
  return undefined;
}

function withStormUpTo(level: Level, position: Position, amount: number) {
  const missing = amount - countOf(tokensOnTile(level, position), "storm");
  return missing > 0 ? changeTileTokens(level, position, "storm", missing) : level;
}

export function zapChainSetup(raw: Level, steps: SequenceStep[], line: Move[], zapper: HeroClass): Level | undefined {
  const end = stateBefore(raw, line, line.length);
  const hero = end.heroes.find(({ heroClass }) => heroClass === zapper);
  if (!hero || !isStormable(raw, hero.position)) {
    return undefined;
  }
  const survivors = breakingSurvivors(raw, steps, line, end)
    .map(({ position }) => position)
    .sort((first, second) => distanceBetween(hero.position, first) - distanceBetween(hero.position, second));
  const chain = survivors.reduce<Position[] | undefined>((grown, survivor) => {
    const path = grown && stormPathTo(raw, grown, survivor);
    return path && [...grown, ...path.filter((tile) => !grown.some((known) => samePosition(known, tile)))];
  }, [hero.position]);
  if (!chain || survivors.length === 0) {
    return undefined;
  }
  return chain.reduce(
    (level, tile) => withStormUpTo(level, tile, samePosition(tile, hero.position) ? ZAPPER_TILE_STORM : 1),
    raw,
  );
}
