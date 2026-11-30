import { ROOK_DIRECTIONS, isOnBoard, step, type Position } from "../board";
import { changeTileTokens, placedMonsterAt, puzzleFromLevel, type Level } from "../level";
import { tokensOnTile, type PuzzleState } from "../puzzle";
import { countOf } from "../tokens";
import { isTaken, rayFrom, withMonsterAt, type Edits } from "./boardEdits";
import { ACTION_TRAITS } from "./feasibility";
import { applyMove, type Move } from "./moves";
import { pick } from "./random";
import { isInDirection, type SequenceStep } from "./sequence";

export type Setup = () => Level | undefined;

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
