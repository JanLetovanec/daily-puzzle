import { HERO_TEMPLATES, type HeroClass } from "../heroes";
import { ACTION_TRAITS, AIM_DIRECTIONS, sequenceProblems } from "./feasibility";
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
};

export type Generated = { sequences: SequenceStep[][]; attempts: number };

const AIMS_WITH_A_DIRECTION = new Set(["line", "diagonal"]);

function aimed(random: Random, step: SequenceStep): SequenceStep {
  const { aim } = ACTION_TRAITS[step.actionId];
  const direction = step.direction ?? (AIMS_WITH_A_DIRECTION.has(aim) ? pick(random, AIM_DIRECTIONS[aim]) : undefined);
  return direction ? { ...step, direction } : step;
}

function isSameAction(first: SequenceStep, second: SequenceStep) {
  return first.heroClass === second.heroClass && first.actionId === second.actionId;
}

function randomSequence(random: Random, { minSteps, maxSteps, heroClasses, mustUse }: GenerateOptions) {
  const length = Math.max(mustUse.length, between(random, minSteps, maxSteps));
  const pool = heroClasses
    .flatMap((heroClass) => HERO_TEMPLATES[heroClass].actions.map(({ id }) => ({ heroClass, actionId: id })))
    .filter((candidate) => !mustUse.some((must) => isSameAction(must, candidate)));
  const extras = shuffled(random, pool).slice(0, length - mustUse.length);
  return shuffled(random, [...mustUse, ...extras]).map((step) => aimed(random, step));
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
    if (!seen.has(key) && sequenceProblems(sequence).length === 0) {
      seen.add(key);
      sequences.push(sequence);
    }
  }
  return { sequences, attempts };
}
