import { HERO_TEMPLATES, type HeroClass } from "../heroes";
import { ACTION_TRAITS, AIM_DIRECTIONS, benefitsFrom, sequenceProblems } from "./feasibility";
import { between, mulberry32, pick, shuffled, type Random } from "./random";
import { describeSequence, type SequenceStep } from "./sequence";

export type GenerateOptions = {
  minSteps: number;
  maxSteps: number;
  heroClasses: HeroClass[];
  mustUse: SequenceStep[];
  count: number;
  seed: number;
  maxAttempts: number;
  withDirections?: boolean;
};

export type Generated = { sequences: SequenceStep[][]; attempts: number };

const AIMS_WITH_A_DIRECTION = new Set(["line", "diagonal"]);
const PADDING_ATTEMPTS = 200;
const INSERTION_ATTEMPTS = 20;

function aimed(random: Random, step: SequenceStep): SequenceStep {
  const { aim } = ACTION_TRAITS[step.actionId];
  const direction = step.direction ?? (AIMS_WITH_A_DIRECTION.has(aim) ? pick(random, AIM_DIRECTIONS[aim]) : undefined);
  return direction ? { ...step, direction } : step;
}

function withDirectionsIfAsked(random: Random, steps: SequenceStep[], { withDirections }: GenerateOptions) {
  return withDirections ? steps.map((step) => aimed(random, step)) : steps;
}

function canMoveMonsters({ actionId }: SequenceStep) {
  return ACTION_TRAITS[actionId].pushes;
}

function canFinish({ actionId }: SequenceStep) {
  return ACTION_TRAITS[actionId].attacks || ACTION_TRAITS[actionId].pushes;
}

function suitsHallowedGround(steps: SequenceStep[]) {
  const hallowedAt = steps.findIndex(({ actionId }) => actionId === "hallowedGround");
  const last = steps.at(-1);
  return hallowedAt === -1 || (steps.slice(hallowedAt + 1).some(canMoveMonsters) && last !== undefined && canFinish(last));
}

function isSameAction(first: SequenceStep, second: SequenceStep) {
  return first.heroClass === second.heroClass && first.actionId === second.actionId;
}

function unusedActions(heroClasses: HeroClass[], used: SequenceStep[]): SequenceStep[] {
  return heroClasses
    .flatMap((heroClass) => HERO_TEMPLATES[heroClass].actions.map(({ id }) => ({ heroClass, actionId: id })))
    .filter((candidate) => !used.some((step) => isSameAction(step, candidate)));
}

function stepCount(steps: SequenceStep[], heroClass: HeroClass) {
  return steps.filter((step) => step.heroClass === heroClass).length;
}

function balancedExtras(random: Random, pool: SequenceStep[], used: SequenceStep[], count: number) {
  const extras: SequenceStep[] = [];
  let left = shuffled(random, pool);
  while (extras.length < count && left.length > 0) {
    const chosen = [...used, ...extras];
    const heroes = [...new Set(left.map(({ heroClass }) => heroClass))];
    const fewest = Math.min(...heroes.map((heroClass) => stepCount(chosen, heroClass)));
    const hero = pick(random, heroes.filter((heroClass) => stepCount(chosen, heroClass) === fewest));
    const extra = left.find(({ heroClass }) => heroClass === hero);
    if (!extra) {
      break;
    }
    extras.push(extra);
    left = left.filter((step) => step !== extra);
  }
  return extras;
}

function isSound(steps: SequenceStep[]) {
  return sequenceProblems(steps).length === 0 && suitsHallowedGround(steps);
}

function randomSequence(random: Random, options: GenerateOptions) {
  const { minSteps, maxSteps, heroClasses, mustUse } = options;
  const length = Math.max(mustUse.length, between(random, minSteps, maxSteps));
  const pool = unusedActions(heroClasses, mustUse);
  const extras = balancedExtras(random, pool, mustUse, length - mustUse.length);
  return withDirectionsIfAsked(random, shuffled(random, [...mustUse, ...extras]), options);
}

export function generateSequences(options: GenerateOptions): Generated {
  const random = mulberry32(options.seed);
  const sequences: SequenceStep[][] = [];
  const seen = new Set<string>();
  let attempts = 0;
  while (sequences.length < options.count && attempts < options.maxAttempts) {
    attempts++;
    const sequence = randomSequence(random, options);
    const key = describeSequence(sequence);
    if (!seen.has(key) && isSound(sequence)) {
      seen.add(key);
      sequences.push(sequence);
    }
  }
  return { sequences, attempts };
}

export function paddedSequence(random: Random, steps: SequenceStep[], length: number, heroClasses: HeroClass[]) {
  const pool = unusedActions(heroClasses, steps);
  if (pool.length < length - steps.length) {
    return undefined;
  }
  for (let attempt = 0; attempt < PADDING_ATTEMPTS; attempt++) {
    const extras = balancedExtras(random, pool, steps, length - steps.length);
    const padded = extras.reduce((sequence, extra) => {
      const at = between(random, 0, sequence.length);
      return [...sequence.slice(0, at), extra, ...sequence.slice(at)];
    }, steps);
    if (isSound(padded)) {
      return padded;
    }
  }
  return undefined;
}

function withOneOfInserted(random: Random, steps: SequenceStep[], extras: SequenceStep[], earliest: number, latest: number) {
  for (const extra of shuffled(random, extras)) {
    for (let attempt = 0; attempt < INSERTION_ATTEMPTS; attempt++) {
      const at = between(random, earliest, latest);
      const inserted = [...steps.slice(0, at), extra, ...steps.slice(at)];
      if (isSound(inserted)) {
        return inserted;
      }
    }
  }
  return undefined;
}

export function withStepInserted(
  random: Random,
  steps: SequenceStep[],
  heroClasses: HeroClass[],
  isWanted: (step: SequenceStep) => boolean,
  latestIndex: number,
) {
  return withOneOfInserted(random, steps, unusedActions(heroClasses, steps).filter(isWanted), 0, latestIndex);
}

function beneficiariesOf(steps: SequenceStep[], supportIndex: number, heroClasses: HeroClass[]): SequenceStep[] {
  const support = steps[supportIndex];
  return support.actionId === "haste"
    ? steps.slice(0, supportIndex).map(({ heroClass, actionId }) => ({ heroClass, actionId }))
    : unusedActions(heroClasses, steps).filter((step) => benefitsFrom(support, step));
}

export function withBeneficiaryInserted(
  random: Random,
  steps: SequenceStep[],
  heroClasses: HeroClass[],
  supportIndex: number,
) {
  return withOneOfInserted(random, steps, beneficiariesOf(steps, supportIndex, heroClasses), supportIndex + 1, steps.length);
}
