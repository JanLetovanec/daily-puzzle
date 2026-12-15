import { ACTION_RULES, actionAvailability, actionTargets, type Availability } from "../actions";
import { samePosition, step, type Position } from "../board";
import { HERO_TEMPLATES, type ActionId, type HeroClass } from "../heroes";
import type { PuzzleState } from "../puzzle";
import { TOKEN_INFO } from "../tokens";
import { actionName, movesOnto, tryMove, type Move } from "./moves";

export type StepRole = { name: string; fits?: (before: PuzzleState, move: Move, after: PuzzleState) => boolean };

export type SequenceStep = { heroClass: HeroClass; actionId: ActionId; direction?: Position; role?: StepRole };

const COMPASS: Record<string, Position> = {
  north: { column: 0, row: -1 },
  northeast: { column: 1, row: -1 },
  east: { column: 1, row: 0 },
  southeast: { column: 1, row: 1 },
  south: { column: 0, row: 1 },
  southwest: { column: -1, row: 1 },
  west: { column: -1, row: 0 },
  northwest: { column: -1, row: -1 },
};

const COMPASS_ABBREVIATIONS: Record<string, string> = {
  n: "north",
  ne: "northeast",
  e: "east",
  se: "southeast",
  s: "south",
  sw: "southwest",
  w: "west",
  nw: "northwest",
};

const STEP_SEPARATOR = /,|;|\n|->|→|\bthen\b/i;

function normalised(text: string) {
  return text.toLowerCase().replace(/[^a-z]/g, "");
}

function directionNamed(text: string): Position | undefined {
  const name = normalised(text);
  return COMPASS[COMPASS_ABBREVIATIONS[name] ?? name];
}

export function directionName(direction: Position) {
  return Object.keys(COMPASS).find((name) => samePosition(COMPASS[name], direction)) ?? "somewhere";
}

function splitDirection(words: string[]): [string[], Position | undefined] {
  for (const size of [2, 1]) {
    const direction = words.length > size ? directionNamed(words.slice(-size).join("")) : undefined;
    if (direction) {
      return [words.slice(0, -size), direction];
    }
  }
  return [words, undefined];
}

function parseStep(text: string): SequenceStep {
  const [heroWord = "", ...rest] = text.trim().split(/\s+/);
  const heroClasses = Object.keys(HERO_TEMPLATES) as HeroClass[];
  const heroClass = heroClasses.find((name) => normalised(name) === normalised(heroWord));
  if (!heroClass) {
    throw new Error(`"${text.trim()}": unknown hero "${heroWord}". Known: ${heroClasses.join(", ")}.`);
  }
  const [actionWords, direction] = splitDirection(rest);
  const actions = HERO_TEMPLATES[heroClass].actions;
  const wanted = normalised(actionWords.join(""));
  const action = actions.find(({ id, name }) => normalised(id) === wanted || normalised(name) === wanted);
  if (!action) {
    const known = actions.map(({ name }) => name).join(", ");
    throw new Error(`"${text.trim()}": ${heroClass} has no action "${actionWords.join(" ")}". Known: ${known}.`);
  }
  return direction ? { heroClass, actionId: action.id, direction } : { heroClass, actionId: action.id };
}

export function parseSequence(text: string): SequenceStep[] {
  const steps = text
    .split(STEP_SEPARATOR)
    .filter((part) => part.trim() !== "")
    .map(parseStep);
  if (steps.length === 0) {
    throw new Error("The sequence is empty.");
  }
  return steps;
}

export function describeStep({ heroClass, actionId, direction }: SequenceStep) {
  return `${heroClass} ${actionName({ heroClass }, actionId)}${direction ? ` ${directionName(direction)}` : ""}`;
}

export function describeSequence(steps: SequenceStep[]) {
  return steps.map(describeStep).join(", ");
}

export function heroesIn(steps: SequenceStep[]): HeroClass[] {
  return [...new Set(steps.map(({ heroClass }) => heroClass))];
}

export function isInDirection(origin: Position, target: Position, direction: Position) {
  const distance = Math.max(Math.abs(target.column - origin.column), Math.abs(target.row - origin.row));
  return distance > 0 && samePosition(step(origin, direction, distance), target);
}

export function stepMoves(state: PuzzleState, { heroClass, actionId, direction }: SequenceStep): Move[] {
  const hero = state.heroes.find((candidate) => candidate.heroClass === heroClass);
  if (
    !hero ||
    !hero.actions.some(({ id }) => id === actionId) ||
    actionAvailability(state, hero, actionId) !== "ready"
  ) {
    return [];
  }
  return actionTargets(state, hero, actionId)
    .filter((target) => !direction || isInDirection(hero.position, target, direction))
    .flatMap((target) => movesOnto(state, hero, actionId, target));
}

export function isPinned({ role }: SequenceStep) {
  return role !== undefined;
}

export function roleMoves(state: PuzzleState, sequenceStep: SequenceStep): Move[] {
  const moves = stepMoves(state, sequenceStep);
  const fits = sequenceStep.role?.fits;
  if (!fits) {
    return moves;
  }
  return moves.filter((move) => {
    const after = tryMove(state, move);
    return after !== undefined && fits(state, move, after);
  });
}

function refreshesALaterRepeat(state: PuzzleState, steps: SequenceStep[], index: number, { target, choice }: Move) {
  const refreshed = state.heroes.find(({ position }) => samePosition(position, target));
  const nextHaste = steps.findIndex(({ actionId }, at) => at > index && actionId === "haste");
  return steps
    .slice(index + 1, nextHaste === -1 ? undefined : nextHaste)
    .some(({ heroClass, actionId }) => heroClass === refreshed?.heroClass && actionId === choice);
}

export function sequenceMoves(state: PuzzleState, steps: SequenceStep[], index: number): Move[] {
  const moves = roleMoves(state, steps[index]);
  const refreshing = moves.filter((move) => refreshesALaterRepeat(state, steps, index, move));
  return refreshing.length > 0 ? refreshing : moves;
}

export function playedAsStep(state: PuzzleState, { heroClass, actionId, direction }: SequenceStep, move: Move) {
  const hero = state.heroes.find((candidate) => candidate.id === move.heroId);
  const isAsStep =
    hero?.heroClass === heroClass &&
    move.actionId === actionId &&
    hero.actions.some(({ id }) => id === actionId) &&
    (!direction || isInDirection(hero.position, move.target, direction));
  return isAsStep ? tryMove(state, move) : undefined;
}

export type StepStuck = Availability | "noHero" | "lacksAction" | "noFittingMove";

export function howStepIsStuck(state: PuzzleState, sequenceStep: SequenceStep): StepStuck {
  const { heroClass, actionId, role } = sequenceStep;
  const hero = state.heroes.find((candidate) => candidate.heroClass === heroClass);
  if (!hero) {
    return "noHero";
  }
  if (!hero.actions.some(({ id }) => id === actionId)) {
    return "lacksAction";
  }
  const availability = actionAvailability(state, hero, actionId);
  return availability === "ready" && role && stepMoves(state, sequenceStep).length > 0 ? "noFittingMove" : availability;
}

export function describeStuck(stuck: StepStuck, { heroClass, actionId, direction }: SequenceStep) {
  const { cost } = ACTION_RULES[actionId];
  const reasons: Record<StepStuck, string> = {
    noHero: `there is no ${heroClass}`,
    lacksAction: `the ${heroClass} does not have ${actionName({ heroClass }, actionId)} in this level`,
    noFittingMove: "no move fits its role",
    ready: `it has no target ${direction ? directionName(direction) : ""}`.trim(),
    failed: "the puzzle has already failed",
    frozen: "the hero is Frozen",
    rooted: "the hero is Rooted",
    used: "it was already used",
    cannotPay: cost ? `it cannot pay its ${TOKEN_INFO[cost.type].name}` : "the cost cannot be paid",
    noTarget: "it has no target at all",
  };
  return reasons[stuck];
}

export function whyStepIsStuck(state: PuzzleState, sequenceStep: SequenceStep) {
  const stuck = howStepIsStuck(state, sequenceStep);
  const reason = describeStuck(stuck, sequenceStep);
  return stuck === "noFittingMove" ? `${reason} (${sequenceStep.role?.name})` : reason;
}
