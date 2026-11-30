import { ROOK_DIRECTIONS, allPositions, distanceBetween, isOnBoard, step, type Position } from "../board";
import { changeTileTokens, placedMonsterAt, puzzleFromLevel, type Level } from "../level";
import { MONSTER_TEMPLATES } from "../monsters";
import { tokensOnTile, type PuzzleState } from "../puzzle";
import type { MonsterStatusId } from "../statuses";
import { countOf } from "../tokens";
import {
  MONSTER_KINDS,
  editableMonsters,
  freePositions,
  isTaken,
  rayFrom,
  withMonsterAt,
  withMonsterKind,
  type Edits,
} from "./boardEdits";
import { ACTION_TRAITS } from "./feasibility";
import { applyMove, type Move } from "./moves";
import { pick } from "./random";
import { isInDirection, type SequenceStep } from "./sequence";

export type Setup = () => Level | undefined;

const HARMFUL_GIMMICKS: ReadonlySet<MonsterStatusId> = new Set(["overwatch", "retaliate", "fireBurst"]);
const HARMFUL_KINDS = MONSTER_KINDS.filter((kind) => HARMFUL_GIMMICKS.has(MONSTER_TEMPLATES[kind].gimmick));
const THREAT_HERO_RADIUS = 2;

type HallowedPlan = { level: Level; edits: Edits; priestClass: string; priestShift: Position; aims: Position[] };

export function stateBefore(raw: Level, line: Move[], index: number) {
  return line.slice(0, index).reduce(applyMove, puzzleFromLevel(raw));
}

function heroFor(state: PuzzleState | Level, { heroClass }: SequenceStep) {
  return state.heroes.find((hero) => hero.heroClass === heroClass);
}

function aimsOf({ direction }: SequenceStep) {
  return direction ? [direction] : ROOK_DIRECTIONS;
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
  return { ...level, heroes: level.heroes.map((hero) => (hero === priest ? { ...hero, position: start } : hero)) };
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
