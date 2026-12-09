import { directionTo, distanceBetween, samePosition, type Position } from "../board";
import { monsterId, puzzleFromLevel, settledLevel, type Level } from "../level";
import type { PuzzleState } from "../puzzle";
import { freePositions, withMonsterMoved } from "./boardEdits";
import { ACTION_TRAITS } from "./feasibility";
import { fitHitPoints } from "./fill";
import { partyActions, type Missed } from "./motifs";
import { applyMove, type Move } from "./moves";
import type { OverwatchLine } from "./overwatchLine";
import { shuffled, type Random } from "./random";
import type { SequenceStep, StepRole } from "./sequence";
import { withoutShortcut } from "./shortcuts";
import { lineWithoutStep } from "./verify";

export type Planned = { level: Level; steps: SequenceStep[]; line: Move[] };

export type ShortcutVariant = "acrossAnotherWay" | "beyondReachable" | "crossesForNothing" | "other";

export type CrossingShortcuts = {
  random: Random;
  motif: OverwatchLine;
  real: SequenceStep;
  crossing: SequenceStep;
  reasonAttack?: SequenceStep;
  reserved: Position[];
  isSound: (planned: Planned) => boolean;
  rerolled: (level: Level, steps: SequenceStep[]) => Planned | undefined;
  missed?: Missed;
};

export type Unshortcut = { planned: Planned; fixes: string[]; unfixed?: ShortcutVariant };

export type Diagnosis = { variant: ShortcutVariant; nearSide: number; monsterId?: string };

type Fix = { name: string; applied: (planned: Planned, diagnosis: Diagnosis, context: CrossingShortcuts) => Planned | undefined };

export const VARIANT_NAMES: Record<ShortcutVariant, string> = {
  acrossAnotherWay: "gets across another way",
  beyondReachable: "reaches the monster beyond from this side",
  crossesForNothing: "crosses for nothing",
  other: "skips the crossing some other way",
};

const FIX_ROUNDS = 3;
const ATTACKS_TRIED = 2;
const MONSTER_SPOTS_TRIED = 4;
const CROSSER_SPOTS_TRIED = 2;
const NEAR_LINE = 2;

function isAmong(positions: Position[]) {
  return (position: Position) => positions.some((other) => samePosition(other, position));
}

export function sideOf({ goblin, line }: OverwatchLine) {
  const along = directionTo(goblin, line[0]);
  return (position: Position) => Math.sign(along.column === 0 ? position.column - goblin.column : position.row - goblin.row);
}

function isNearLine({ line }: OverwatchLine) {
  return (position: Position) => line.some((tile) => distanceBetween(tile, position) <= NEAR_LINE);
}

function fittedOf({ level, steps, line }: Planned) {
  const fitted = fitHitPoints(settledLevel(level), steps, line);
  return typeof fitted === "string" ? undefined : fitted;
}

function struckMonster(before: PuzzleState | undefined, after: PuzzleState | undefined, goblinId: string) {
  return before?.monsters.find(
    ({ id, hp }) => id !== goblinId && (after?.monsters.find((monster) => monster.id === id)?.hp ?? 0) < hp,
  )?.id;
}

export function diagnosed(
  fitted: Level,
  steps: SequenceStep[],
  shortcut: Move[],
  { motif, real, crossing, reasonAttack }: Pick<CrossingShortcuts, "motif" | "real" | "crossing" | "reasonAttack">,
): Diagnosis {
  const side = sideOf(motif);
  const shortSteps = steps.filter((step) => step !== real);
  const states = shortcut.reduce((played, move) => [...played, applyMove(played[played.length - 1], move)], [puzzleFromLevel(fitted)]);
  const at = shortSteps.indexOf(crossing);
  const move = shortcut[at];
  const before = move && states[at].heroes.find(({ id }) => id === move.heroId);
  const after = move && states[at + 1].heroes.find(({ id }) => id === move.heroId);
  if (!before || !after) {
    return { variant: "other", nearSide: 0 };
  }
  const nearSide = side(before.position);
  const endSide = side(after.position);
  if (nearSide !== 0 && endSide === -nearSide) {
    return { variant: "acrossAnotherWay", nearSide };
  }
  if (nearSide === 0 || endSide !== nearSide) {
    return { variant: "other", nearSide };
  }
  const reasonAt = reasonAttack ? shortSteps.indexOf(reasonAttack) : -1;
  const struck = reasonAt === -1 ? undefined : struckMonster(states[reasonAt], states[reasonAt + 1], motif.goblinId);
  return struck ? { variant: "beyondReachable", nearSide, monsterId: struck } : { variant: "crossesForNothing", nearSide };
}

function hitsBeyond(motif: OverwatchLine, nearSide: number): StepRole["fits"] {
  const side = sideOf(motif);
  const hpBeyond = (state: PuzzleState) =>
    state.monsters
      .filter(({ id, position }) => id !== motif.goblinId && side(position) === -nearSide)
      .reduce((total, { hp }) => total + hp, 0);
  return (before, _move, after) => hpBeyond(after) < hpBeyond(before);
}

const walled: Fix = {
  name: "walls",
  applied: (planned, _diagnosis, { random, real, reserved, isSound }) => {
    const index = planned.steps.indexOf(real);
    const result = withoutShortcut(random, planned.level, planned.steps, planned.line, index, {
      reserved,
      isSound: (level) => isSound({ ...planned, level }),
    });
    return "level" in result && result.walls > 0 ? { ...planned, level: result.level } : undefined;
  },
};

const neededLater: Fix = {
  name: "needed later",
  applied: (planned, { nearSide }, { random, motif, crossing, rerolled }) => {
    const attacks = partyActions([crossing.heroClass], planned.steps, (actionId) => ACTION_TRAITS[actionId].attacks);
    const at = planned.steps.indexOf(crossing) + 1;
    for (const attack of shuffled(random, attacks).slice(0, ATTACKS_TRIED)) {
      const beyond = { ...attack, role: { name: "attacks a monster beyond the line", fits: hitsBeyond(motif, nearSide) } };
      const again = rerolled(planned.level, [...planned.steps.slice(0, at), beyond, ...planned.steps.slice(at)]);
      if (again) {
        return again;
      }
    }
    return undefined;
  },
};

const monsterMovedBeyond: Fix = {
  name: "monster moved beyond",
  applied: (planned, { nearSide, monsterId: struckId }, { random, motif, reserved, rerolled }) => {
    const monster = planned.level.monsters.find((placed) => monsterId(placed) === struckId);
    const side = sideOf(motif);
    const spots = freePositions(planned.level).filter(
      (position) => side(position) === -nearSide && !isAmong(reserved)(position) && isNearLine(motif)(position),
    );
    for (const spot of monster ? shuffled(random, spots).slice(0, MONSTER_SPOTS_TRIED) : []) {
      const again = monster && rerolled(withMonsterMoved(planned.level, monster, spot), planned.steps);
      if (again) {
        return again;
      }
    }
    return undefined;
  },
};

const crosserMoved: Fix = {
  name: "crosser's start moved",
  applied: (planned, { nearSide }, { random, motif, crossing, reserved, rerolled }) => {
    const side = sideOf(motif);
    const spots = freePositions(planned.level).filter(
      (position) => side(position) === nearSide && !isAmong(reserved)(position) && isNearLine(motif)(position),
    );
    for (const spot of shuffled(random, spots).slice(0, CROSSER_SPOTS_TRIED)) {
      const heroes = planned.level.heroes.map((hero) => (hero.heroClass === crossing.heroClass ? { ...hero, position: spot } : hero));
      const again = rerolled({ ...planned.level, heroes }, planned.steps);
      if (again) {
        return again;
      }
    }
    return undefined;
  },
};

const FIXES: Record<ShortcutVariant, Fix[]> = {
  acrossAnotherWay: [walled],
  beyondReachable: [walled, monsterMovedBeyond],
  crossesForNothing: [neededLater, walled, crosserMoved],
  other: [walled],
};

function firstFixed(planned: Planned, diagnosis: Diagnosis, context: CrossingShortcuts) {
  for (const fix of FIXES[diagnosis.variant]) {
    const fixed = fix.applied(planned, diagnosis, context);
    if (fixed) {
      return { planned: fixed, name: fix.name };
    }
  }
  return undefined;
}

export function withoutCrossingShortcut(planned: Planned, context: CrossingShortcuts): Unshortcut {
  let current = planned;
  const fixes: string[] = [];
  for (let round = 0; ; round++) {
    const fitted = fittedOf(current);
    const shortcut = fitted && lineWithoutStep(fitted, current.steps, current.steps.indexOf(context.real));
    if (!fitted || !shortcut) {
      return { planned: current, fixes };
    }
    const diagnosis = diagnosed(fitted, current.steps, shortcut, context);
    const fixed = round < FIX_ROUNDS ? firstFixed(current, diagnosis, context) : undefined;
    if (!fixed) {
      context.missed?.(`${VARIANT_NAMES[diagnosis.variant]}, and no fix works`, context.crossing);
      return { planned: current, fixes, unfixed: diagnosis.variant };
    }
    current = fixed.planned;
    fixes.push(`${VARIANT_NAMES[diagnosis.variant]}: ${fixed.name}`);
  }
}
