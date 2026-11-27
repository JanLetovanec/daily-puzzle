import type { ActionId, HeroClass } from "../heroes";
import { levelProblems, puzzleFromLevel, type Level } from "../level";
import type { PuzzleState } from "../puzzle";
import { TERMS } from "../terms";
import { applyMove, isWon, moveKey, type Move } from "./moves";
import { findWinningLines, type LineSearch } from "./search";
import { describeStep, stepMoves, whyStepIsStuck, type SequenceStep } from "./sequence";

export type SequenceOutcome = "won" | "wonEarly" | "failed" | "stuck" | "monstersLeft";

export type SequenceRun = { line: Move[]; outcome: SequenceOutcome; state: PuzzleState };

export type ActionRef = { heroClass: HeroClass; actionId: ActionId };

export type KitCheck = { action: ActionRef; needed: boolean | undefined; lineWithout?: Move[] };

export type SequenceCheck = { start: PuzzleState; line?: Move[]; problem?: string; unneededSteps: number[] };

export type Verification = SequenceCheck & {
  levelProblems: string[];
  kit: KitCheck[];
  otherLines?: LineSearch;
  passed: boolean;
};

const OTHER_LINES_LIMIT = 200;
const KIT_SHARE_OF_TIME = 0.75;

export function endOfSequence(state: PuzzleState, stepsTaken: number, stepCount: number): SequenceOutcome | undefined {
  if (state.failure) {
    return "failed";
  }
  if (isWon(state)) {
    return stepsTaken === stepCount ? "won" : "wonEarly";
  }
  return stepsTaken === stepCount ? "monstersLeft" : undefined;
}

export function playSequence(state: PuzzleState, steps: SequenceStep[], line: Move[] = []): SequenceRun[] {
  const ended = endOfSequence(state, line.length, steps.length);
  if (ended) {
    return [{ line, outcome: ended, state }];
  }
  const moves = stepMoves(state, steps[line.length]);
  if (moves.length === 0) {
    return [{ line, outcome: "stuck", state }];
  }
  return moves.flatMap((move) => playSequence(applyMove(state, move), steps, [...line, move]));
}

const OUTCOME_PREFERENCE: SequenceOutcome[] = ["stuck", "failed", "wonEarly", "monstersLeft", "won"];

function closestRun(runs: SequenceRun[]) {
  const score = (run: SequenceRun) => run.line.length * 10 + OUTCOME_PREFERENCE.indexOf(run.outcome);
  return runs.reduce((best, run) => (score(run) > score(best) ? run : best));
}

function heroName(state: PuzzleState, heroId: string) {
  return state.heroes.find(({ id }) => id === heroId)?.name ?? heroId;
}

export function explainRun({ line, outcome, state }: SequenceRun, steps: SequenceStep[]) {
  const taken = line.length;
  switch (outcome) {
    case "stuck":
      return `Step ${taken + 1} (${describeStep(steps[taken])}) cannot be taken: ${whyStepIsStuck(state, steps[taken])}.`;
    case "failed": {
      const failure = state.failure;
      const cause = failure
        ? `${failure.monsterName}'s ${TERMS[failure.gimmick].name} harms the ${heroName(state, failure.heroId)}`
        : "a hero is harmed";
      return `Step ${taken} (${describeStep(steps[taken - 1])}) fails: ${cause}.`;
    }
    case "monstersLeft": {
      const alive = state.monsters.map(
        ({ name, position, hp }) => `${name} at ${position.column},${position.row} (${hp} HP)`,
      );
      return `Still alive after the last step: ${alive.join(", ")}.`;
    }
    case "wonEarly":
      return `Every monster is dead after step ${taken}; the steps after it are not needed.`;
    case "won":
      return "The sequence wins.";
  }
}

function isWinnable(start: PuzzleState, steps: SequenceStep[]) {
  return playSequence(start, steps).some(({ outcome }) => outcome === "won" || outcome === "wonEarly");
}

export function checkSequence(level: Level, steps: SequenceStep[]): SequenceCheck {
  const start = puzzleFromLevel(level);
  const runs = playSequence(start, steps);
  const winning = runs.find(({ outcome }) => outcome === "won");
  if (!winning) {
    return { start, problem: explainRun(closestRun(runs), steps), unneededSteps: [] };
  }
  const unneededSteps = steps.flatMap((_, index) => (isWinnable(start, withoutStep(steps, index)) ? [index] : []));
  return { start, line: winning.line, unneededSteps };
}

function withoutStep(steps: SequenceStep[], index: number) {
  return steps.filter((_, kept) => kept !== index);
}

function kitActions(level: Level): ActionRef[] {
  return level.heroes.flatMap(({ heroClass, actions }) => actions.map((actionId) => ({ heroClass, actionId })));
}

function withoutAction(level: Level, { heroClass, actionId }: ActionRef): Level {
  return {
    ...level,
    heroes: level.heroes.map((hero) =>
      hero.heroClass === heroClass ? { ...hero, actions: hero.actions.filter((id) => id !== actionId) } : hero,
    ),
  };
}

function isUsedBy(steps: SequenceStep[], { heroClass, actionId }: ActionRef) {
  return steps.some((step) => step.heroClass === heroClass && step.actionId === actionId);
}

export function checkKit(level: Level, steps: SequenceStep[], line: Move[], deadline: number): KitCheck[] {
  const actions = kitActions(level);
  return actions.map((action, index) => {
    if (!isUsedBy(steps, action)) {
      return { action, needed: false, lineWithout: line };
    }
    const share = (deadline - Date.now()) / (actions.length - index);
    const { lines, complete } = findWinningLines(puzzleFromLevel(withoutAction(level, action)), 1, Date.now() + share);
    if (lines.length > 0) {
      return { action, needed: false, lineWithout: lines[0] };
    }
    return { action, needed: complete ? true : undefined };
  });
}

function lineKey(line: Move[]) {
  return line.map(moveKey).join(" ");
}

function otherWinningLines(start: PuzzleState, line: Move[], deadline: number): LineSearch {
  const { lines, complete } = findWinningLines(start, OTHER_LINES_LIMIT + 1, deadline);
  return { lines: lines.filter((other) => lineKey(other) !== lineKey(line)), complete };
}

export function verifySolution(level: Level, steps: SequenceStep[], timeLimitMs = 20_000): Verification {
  const startedAt = Date.now();
  const sequence = checkSequence(level, steps);
  const problems = levelProblems(level);
  if (!sequence.line) {
    return { ...sequence, levelProblems: problems, kit: [], passed: false };
  }
  const kit = checkKit(level, steps, sequence.line, startedAt + timeLimitMs * KIT_SHARE_OF_TIME);
  const otherLines = otherWinningLines(sequence.start, sequence.line, startedAt + timeLimitMs);
  const passed =
    problems.length === 0 && sequence.unneededSteps.length === 0 && kit.every(({ needed }) => needed !== false);
  return { ...sequence, levelProblems: problems, kit, otherLines, passed };
}
