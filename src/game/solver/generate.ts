import { HERO_TEMPLATES, type ActionId, type HeroClass } from "../heroes";
import { ACTION_TRAITS, AIM_DIRECTIONS, benefitsFrom, sequenceProblems } from "./feasibility";
import { between, mulberry32, pick, shuffled, type Random } from "./random";
import { describeSequence, heroesIn, type SequenceStep } from "./sequence";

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
const SMALLEST_PARTY = 2;
const LARGEST_PARTY = 3;
export const GENERATOR_HERO_CLASSES: HeroClass[] = ["Fighter", "Priest", "Rogue"];

const PAIRED_HEROES: ReadonlySet<HeroClass> = new Set(["Priest"]);
const FIRST_REPEAT_AFTER_HASTE: ActionId = "smite";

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

const EVERY_ACTION = unusedActions(GENERATOR_HERO_CLASSES, []);

function needsPartner(step: SequenceStep) {
  return (
    PAIRED_HEROES.has(step.heroClass) &&
    (step.actionId === "haste" || EVERY_ACTION.some((other) => benefitsFrom(step, other)))
  );
}

function partnerIndex(steps: SequenceStep[], supportIndex: number) {
  const support = steps[supportIndex];
  const earlier = steps.slice(0, supportIndex);
  const isPartner = (step: SequenceStep) =>
    support.actionId === "haste" ? earlier.some((original) => isSameAction(original, step)) : benefitsFrom(support, step);
  return steps.findIndex((step, at) => at > supportIndex && isPartner(step));
}

function partnerFor(random: Random, steps: SequenceStep[], supportIndex: number, heroClasses: HeroClass[]) {
  const candidates = beneficiariesOf(steps, supportIndex, heroClasses);
  const favourites =
    steps[supportIndex].actionId === "haste"
      ? candidates.filter(({ actionId }) => actionId === FIRST_REPEAT_AFTER_HASTE)
      : [];
  return pick(random, favourites) ?? pick(random, candidates);
}

function isReplaceable(steps: SequenceStep[], at: number, kept: SequenceStep[]) {
  const step = steps[at];
  return (
    !kept.includes(step) &&
    !needsPartner(step) &&
    steps.some((other, index) => index !== at && other.heroClass === step.heroClass)
  );
}

function withPartners(random: Random, steps: SequenceStep[], heroClasses: HeroClass[], kept: SequenceStep[]) {
  const partners = new Set<number>();
  let paired = steps;
  for (let index = 0; index < paired.length; index++) {
    if (!needsPartner(paired[index])) {
      continue;
    }
    const found = partnerIndex(paired, index);
    if (found !== -1) {
      partners.add(found);
      continue;
    }
    const partner = partnerFor(random, paired, index, heroClasses);
    const slots = [...paired.keys()].filter((at) => at > index && !partners.has(at) && isReplaceable(paired, at, kept));
    const slot = pick(random, slots);
    if (!partner || slot === undefined) {
      return undefined;
    }
    paired = paired.map((step, at) => (at === slot ? partner : step));
    partners.add(slot);
  }
  return paired;
}

function isSound(steps: SequenceStep[]) {
  return sequenceProblems(steps).length === 0 && suitsHallowedGround(steps);
}

function randomParty(random: Random, { heroClasses, mustUse }: GenerateOptions, length: number) {
  const required = heroesIn(mustUse);
  const others = shuffled(random, heroClasses.filter((heroClass) => !required.includes(heroClass)));
  const wanted = between(random, SMALLEST_PARTY, LARGEST_PARTY) - required.length;
  return [...required, ...others.slice(0, Math.max(0, Math.min(wanted, length - mustUse.length)))];
}

function randomSequence(random: Random, options: GenerateOptions) {
  const { minSteps, maxSteps, mustUse } = options;
  const length = Math.max(mustUse.length, between(random, minSteps, maxSteps));
  const party = randomParty(random, options, length);
  const firstSteps = party
    .filter((heroClass) => !mustUse.some((step) => step.heroClass === heroClass))
    .flatMap((heroClass) => pick(random, unusedActions([heroClass], mustUse)) ?? []);
  const chosen = [...mustUse, ...firstSteps];
  const extras = shuffled(random, unusedActions(party, chosen)).slice(0, length - chosen.length);
  const paired = withPartners(random, shuffled(random, [...chosen, ...extras]), party, mustUse);
  return paired && withDirectionsIfAsked(random, paired, options);
}

export function generateSequences(options: GenerateOptions): Generated {
  const random = mulberry32(options.seed);
  const sequences: SequenceStep[][] = [];
  const seen = new Set<string>();
  let attempts = 0;
  while (sequences.length < options.count && attempts < options.maxAttempts) {
    attempts++;
    const sequence = randomSequence(random, options);
    if (!sequence) {
      continue;
    }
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
    const extras = shuffled(random, pool).slice(0, length - steps.length);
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

export function withRepeatInserted(
  random: Random,
  steps: SequenceStep[],
  heroClasses: HeroClass[],
  isWanted: (step: SequenceStep) => boolean,
  latestIndex: number,
) {
  const haste = unusedActions(heroClasses, steps).find(({ actionId }) => actionId === "haste");
  if (!haste) {
    return undefined;
  }
  for (const original of shuffled(random, steps.slice(0, latestIndex).filter(isWanted))) {
    const repeat = { heroClass: original.heroClass, actionId: original.actionId };
    for (let attempt = 0; attempt < INSERTION_ATTEMPTS; attempt++) {
      const hasteAt = between(random, steps.indexOf(original) + 1, latestIndex);
      const repeatAt = between(random, hasteAt + 1, latestIndex + 1);
      const hasted = [...steps.slice(0, hasteAt), haste, ...steps.slice(hasteAt)];
      const inserted = [...hasted.slice(0, repeatAt), repeat, ...hasted.slice(repeatAt)];
      if (isSound(inserted)) {
        return inserted;
      }
    }
  }
  return undefined;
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

function attacks({ actionId }: SequenceStep) {
  return ACTION_TRAITS[actionId].attacks;
}

export function withFinisherAppended(
  random: Random,
  steps: SequenceStep[],
  heroClasses: HeroClass[],
  isFinisher: (step: SequenceStep) => boolean = attacks,
) {
  const unused = unusedActions(heroClasses, steps);
  const attack = pick(random, unused.filter(isFinisher));
  const haste = unused.find(({ actionId }) => actionId === "haste");
  const repeated = pick(random, steps.filter(isFinisher));
  const finishers = [
    ...(attack ? [[...steps, attack]] : []),
    ...(haste && repeated ? [[...steps, haste, { heroClass: repeated.heroClass, actionId: repeated.actionId }]] : []),
  ];
  return finishers.find(isSound);
}
