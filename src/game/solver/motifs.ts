import { distanceBetween, samePosition, type Position } from "../board";
import { HERO_TEMPLATES, type ActionId, type HeroClass } from "../heroes";
import { changeUnitTokens, puzzleFromLevel, settledLevel, type Level, type PlacedHero } from "../level";
import type { PuzzleState } from "../puzzle";
import type { Token } from "../tokens";
import { freePositions } from "./boardEdits";
import {
  ACTION_TRAITS,
  BLINDING_ACTIONS,
  DEFENSIVE_ACTIONS,
  DISARMING_ACTIONS,
  PRODUCED_TOKEN,
  RELOCATING_ACTIONS,
  TILE_TOKEN_ACTIONS,
  neededTokens,
} from "./feasibility";
import type { MotifCheck } from "./fill";
import { applyMove, tryMove, type Move } from "./moves";
import { pick, shuffled, type Random } from "./random";
import {
  furtherProblem,
  isStepProblem,
  remediesFor,
  stepProblem,
  withRemedy,
  type RemedyScene,
  type StepProblem,
} from "./remedies";
import { describeStep, heroesIn, roleMoves, type SequenceStep } from "./sequence";
import type { SetupPiece } from "./setups";

export type Tool = "kill" | "push" | "disarm" | "blind" | "cancelTokens" | "losBlocking" | "protect";

export type Clears = (before: PuzzleState, after: PuzzleState) => boolean;

export type MotifPlan = {
  base: Level;
  steps: SequenceStep[];
  preferredMoves: ReadonlyMap<SequenceStep, Move>;
  party: HeroClass[];
  check: MotifCheck;
  summary: string;
  depth: number;
  needsRealStep: boolean;
};

export type Rollout = { level: Level; line: Move[] };

export type Gift = { piece: SetupPiece; consumer: SequenceStep };

export type GiftedRollout = Rollout & { gifts: Gift[]; steps: SequenceStep[] };

export type LeadIns = { party: HeroClass[]; used: SequenceStep[] };

export type GenerationProblem = { stage: string; why: string; step?: SequenceStep; final: boolean };

export type ProblemReport = (problem: GenerationProblem) => void;

export type Missed = (why: string, step?: SequenceStep) => void;

export type RolloutRules = {
  reserved: Position[];
  staysSound?: (rollout: Rollout, steps: SequenceStep[]) => boolean;
  report?: Missed;
  repositioning?: LeadIns;
};

export type PoiseRules = { reserved: Position[]; alsoReady?: SequenceStep[]; party?: HeroClass[]; leadIns?: SequenceStep[] };

export type MissTally = { missed: Missed; mostly: () => { why: string; step?: SequenceStep } | undefined };

type Played = { level: Level; move: Move; gifts: SetupPiece[] };

type Unplayed = { problem: () => StepProblem };

type Placed = { level: Level; problem: StepProblem };

type Tried = Played | { problem?: StepProblem; placed?: Placed };

type Readiness = {
  isReady: (start: PuzzleState) => boolean;
  whyNot: (start: PuzzleState) => { step: SequenceStep; problem: StepProblem };
};

const TOOL_ACTIONS: Record<Tool, (actionId: ActionId) => boolean> = {
  kill: (actionId) => ACTION_TRAITS[actionId].attacks,
  push: (actionId) => ACTION_TRAITS[actionId].pushes,
  disarm: (actionId) =>
    DISARMING_ACTIONS.has(actionId) && !ACTION_TRAITS[actionId].pushes && !BLINDING_ACTIONS.has(actionId),
  blind: (actionId) => BLINDING_ACTIONS.has(actionId),
  cancelTokens: (actionId) => TILE_TOKEN_ACTIONS.has(actionId),
  losBlocking: (actionId) => ACTION_TRAITS[actionId].pushes,
  protect: (actionId) => DEFENSIVE_ACTIONS.has(actionId),
};

export const PROTECTION_RECEIVERS: Partial<Record<ActionId, "self" | "anyone">> = { guard: "self", ward: "anyone" };

const POISED_TOKEN_AMOUNTS = [1, 2];
const ROLLOUTS = 100;
const STEP_ATTEMPTS = 3;
const HERO_CHOICES_TRIED = 40;
const REMEDIES_TRIED = 24;
const REMEDY_ROUNDS = 2;
const POISE_SPOTS_REMEDIED = 4;
const POISE_REMEDIES_TRIED = 16;
const LEAD_INS_TRIED = 3;
const MOTIF_REACH = 2;

function isSameAction(first: SequenceStep, second: SequenceStep) {
  return first.heroClass === second.heroClass && first.actionId === second.actionId;
}

export function partyActions(
  party: HeroClass[],
  used: SequenceStep[],
  isWanted: (actionId: ActionId) => boolean,
): SequenceStep[] {
  return party
    .flatMap((heroClass) => HERO_TEMPLATES[heroClass].actions.map(({ id }) => ({ heroClass, actionId: id })))
    .filter((candidate) => isWanted(candidate.actionId) && !used.some((step) => isSameAction(step, candidate)));
}

export function toolActions(tool: Tool, party: HeroClass[], used: SequenceStep[]) {
  return partyActions(party, used, TOOL_ACTIONS[tool]);
}

export function attacksNeedingTokenOf(provider: SequenceStep, party: HeroClass[], used: SequenceStep[]) {
  const produced = PRODUCED_TOKEN[provider.actionId];
  const others = party.filter((heroClass) => heroClass !== provider.heroClass);
  return produced
    ? partyActions(others, used, (actionId) => ACTION_TRAITS[actionId].attacks && neededTokens(actionId).includes(produced))
    : [];
}

export function attacksProtectedBy(provider: SequenceStep, party: HeroClass[], used: SequenceStep[]) {
  const receiver = PROTECTION_RECEIVERS[provider.actionId];
  const protectedHeroes = receiver === "self" ? [provider.heroClass] : receiver === "anyone" ? party : [];
  return partyActions(protectedHeroes, used, (actionId) => ACTION_TRAITS[actionId].attacks);
}

export function poisedTokenBundles(actionId: ActionId): Token[][] {
  const bundles = neededTokens(actionId).flatMap((type) => POISED_TOKEN_AMOUNTS.map((count) => [{ type, count }]));
  return [[], ...bundles];
}

export function withHero(level: Level, hero: PlacedHero): Level {
  return { ...level, heroes: [...level.heroes, hero] };
}

export function leading(leadIn: SequenceStep, target: SequenceStep): SequenceStep {
  return {
    ...leadIn,
    role: {
      name: `lets ${describeStep(target)} reach`,
      fits: (_before, _move, after) => !after.failure && roleMoves(after, target).length > 0,
    },
  };
}

function repositionsFor(step: SequenceStep, { party, used }: LeadIns) {
  return [
    ...partyActions([step.heroClass], used, (actionId) => RELOCATING_ACTIONS.has(actionId)),
    ...partyActions(
      party.filter((heroClass) => heroClass !== step.heroClass),
      used,
      (actionId) => ACTION_TRAITS[actionId].pushes,
    ),
  ];
}

export function isReserved(reserved: Position[]) {
  return (position: Position) => reserved.some((taken) => samePosition(taken, position));
}

function startOf(level: Level) {
  return puzzleFromLevel(settledLevel(level));
}

function replayed(level: Level, line: Move[]) {
  return line.reduce<PuzzleState | undefined>((state, move) => state && tryMove(state, move), startOf(level));
}

function withCoreActions(level: Level, core: SequenceStep[]): Level {
  const actionsOf = (heroClass: HeroClass, owned: ActionId[]) => [
    ...new Set([...owned, ...core.filter((step) => step.heroClass === heroClass).map(({ actionId }) => actionId)]),
  ];
  return { ...level, heroes: level.heroes.map((hero) => ({ ...hero, actions: actionsOf(hero.heroClass, hero.actions) })) };
}

function heroChoices(random: Random, level: Level, step: SequenceStep, core: SequenceStep[], rules: RolloutRules) {
  if (level.heroes.some(({ heroClass }) => heroClass === step.heroClass)) {
    return [level];
  }
  const places = shuffled(
    random,
    freePositions(level).filter((place) => !isReserved(rules.reserved)(place)),
  );
  return places.flatMap((position) =>
    poisedTokenBundles(step.actionId).map((tokens) =>
      withCoreActions(withHero(level, { heroClass: step.heroClass, position, tokens, statuses: [], actions: [] }), core),
    ),
  );
}

function withHeroTokens(level: Level, heroClass: HeroClass, bundle: Token[]) {
  const hero = level.heroes.find((placed) => placed.heroClass === heroClass);
  return hero ? bundle.reduce((topped, { type, count }) => changeUnitTokens(topped, hero.position, type, count), level) : level;
}

export function missTally(passOn: Missed): MissTally {
  const seen: { why: string; step?: SequenceStep; count: number }[] = [];
  return {
    missed: (why, step) => {
      const entry = seen.find((each) => each.why === why && each.step === step);
      if (entry) {
        entry.count++;
      } else {
        seen.push({ why, step, count: 1 });
      }
      passOn(why, step);
    },
    mostly: () =>
      seen.reduce<(typeof seen)[number] | undefined>((most, each) => (most && most.count >= each.count ? most : each), undefined),
  };
}

function attempted(
  random: Random,
  candidate: Level,
  line: Move[],
  step: SequenceStep,
  staysSound: (rollout: Rollout) => boolean,
): Played | Unplayed {
  const state = replayed(candidate, line);
  const move = state && pick(random, roleMoves(state, step));
  const after = state && move && applyMove(state, move);
  if (move && after && !after.failure && staysSound({ level: candidate, line: [...line, move] })) {
    return { level: candidate, move, gifts: [] };
  }
  return { problem: () => stepProblem(state, step, after) };
}

function remediedStep(
  random: Random,
  level: Level,
  line: Move[],
  step: SequenceStep,
  core: SequenceStep[],
  rules: RolloutRules,
  problem: StepProblem,
  round = 0,
): Played | { problem: StepProblem } {
  const state = replayed(level, line);
  if (!state || round >= REMEDY_ROUNDS) {
    return { problem };
  }
  const staysSound = (rollout: Rollout) => rules.staysSound?.(rollout, core) ?? true;
  const scene = { random, level, state, step, party: heroesIn(core), isOpen: (place: Position) => !isReserved(rules.reserved)(place) };
  let closest: { problem: StepProblem; level: Level; gifts: SetupPiece[] } | undefined;
  for (const remedy of remediesFor(scene, problem).slice(0, REMEDIES_TRIED)) {
    const gifted = withRemedy(random, level, remedy);
    if (!gifted) {
      continue;
    }
    const candidate = withCoreActions(gifted, core);
    const result = attempted(random, candidate, line, step, staysSound);
    if ("move" in result) {
      return { ...result, gifts: remedy.gifts };
    }
    const next = result.problem();
    if (furtherProblem(closest?.problem ?? problem, next) === next) {
      closest = { problem: next, level: candidate, gifts: remedy.gifts };
    }
  }
  if (!closest) {
    return { problem };
  }
  const deeper = remediedStep(random, closest.level, line, step, core, rules, closest.problem, round + 1);
  return "move" in deeper ? { ...deeper, gifts: [...closest.gifts, ...deeper.gifts] } : deeper;
}

function triedStep(random: Random, level: Level, line: Move[], step: SequenceStep, core: SequenceStep[], rules: RolloutRules): Tried {
  const choices = heroChoices(random, level, step, core, rules).slice(0, HERO_CHOICES_TRIED);
  const staysSound = (rollout: Rollout) => rules.staysSound?.(rollout, core) ?? true;
  let furthest: StepProblem | undefined;
  let placed: Placed | undefined;
  for (const [index, candidate] of choices.entries()) {
    const result = attempted(random, candidate, line, step, staysSound);
    if ("move" in result) {
      return result;
    }
    if (index === 0 || rules.report) {
      const problem = result.problem();
      placed = placed ?? { level: candidate, problem };
      furthest = furtherProblem(furthest, problem);
    }
  }
  return { problem: furthest, placed };
}

function rolledStep(
  random: Random,
  level: Level,
  line: Move[],
  step: SequenceStep,
  core: SequenceStep[],
  rules: RolloutRules,
  remedies = true,
): Tried {
  let furthest: StepProblem | undefined;
  let placed: Placed | undefined;
  for (let attempt = 0; attempt < STEP_ATTEMPTS; attempt++) {
    const tried = triedStep(random, level, line, step, core, rules);
    if ("move" in tried) {
      return tried;
    }
    furthest = furtherProblem(furthest, tried.problem);
    placed = tried.placed ?? placed;
  }
  if (!remedies || !placed) {
    return { problem: furthest };
  }
  const remedied = remediedStep(random, placed.level, line, step, core, rules, placed.problem);
  return "move" in remedied ? remedied : { problem: furtherProblem(furthest, remedied.problem) };
}

function ledIn(
  random: Random,
  level: Level,
  line: Move[],
  steps: SequenceStep[],
  index: number,
  { party, used }: LeadIns,
  rules: RolloutRules,
) {
  const step = steps[index];
  for (const leadIn of shuffled(random, repositionsFor(step, { party, used: [...used, ...steps] })).slice(0, LEAD_INS_TRIED)) {
    const reaching = leading(leadIn, step);
    const withLeadIn = [...steps.slice(0, index), reaching, ...steps.slice(index)];
    const first = rolledStep(random, withCoreActions(level, withLeadIn), line, reaching, withLeadIn, rules, false);
    const second = "move" in first ? rolledStep(random, first.level, [...line, first.move], step, withLeadIn, rules, false) : first;
    if ("move" in first && "move" in second) {
      return { steps: withLeadIn, played: [first, second] };
    }
  }
  return undefined;
}

function rolledOut(random: Random, base: Level, planned: SequenceStep[], rules: RolloutRules): GiftedRollout | undefined {
  let steps = planned;
  let level = withCoreActions(base, steps);
  const line: Move[] = [];
  const gifts: Gift[] = [];
  const play = ({ level: after, move, gifts: given }: Played, step: SequenceStep) => {
    level = after;
    line.push(move);
    gifts.push(...given.map((piece) => ({ piece, consumer: step })));
  };
  for (let index = 0; index < steps.length; index++) {
    const step = steps[index];
    const rolled = rolledStep(random, level, line, step, steps, rules);
    if ("move" in rolled) {
      play(rolled, step);
      continue;
    }
    const led = index > 0 && rules.repositioning ? ledIn(random, level, line, steps, index, rules.repositioning, rules) : undefined;
    if (!led) {
      if (rolled.problem) {
        rules.report?.(rolled.problem.why, step);
      }
      return undefined;
    }
    steps = led.steps;
    led.played.forEach((played, offset) => play(played, steps[index + offset]));
    index++;
  }
  return { level, line, gifts, steps };
}

export function rolledOutInto<Result>(
  random: Random,
  base: Level,
  steps: SequenceStep[],
  rules: RolloutRules,
  finished: (rollout: GiftedRollout) => Result | undefined,
): Result | undefined {
  for (let rollout = 0; rollout < ROLLOUTS; rollout++) {
    const rolled = rolledOut(random, base, steps, rules);
    const result = rolled && finished(rolled);
    if (result) {
      return result;
    }
  }
  return undefined;
}

export function rolledOutPlan(
  random: Random,
  base: Level,
  steps: SequenceStep[],
  rules: RolloutRules,
  isSound: (rollout: Rollout) => boolean,
): GiftedRollout | undefined {
  return rolledOutInto(random, base, steps, rules, (rolled) => (isSound(rolled) ? rolled : undefined));
}

export function worksAtStart(state: PuzzleState, tool: SequenceStep, clears: Clears) {
  return roleMoves(state, tool).some((move) => clears(state, applyMove(state, move)));
}

function placedHero(
  random: Random,
  level: Level,
  steps: SequenceStep[],
  { reserved, party = [] }: PoiseRules,
  { isReady, whyNot }: Readiness,
): Level | StepProblem {
  const [first] = steps;
  if (!first) {
    return { kind: "unplayable", why: "there is no step to place a hero for" };
  }
  const existing = level.heroes.find(({ heroClass }) => heroClass === first.heroClass);
  const rest = existing ? { ...level, heroes: level.heroes.filter((hero) => hero !== existing) } : level;
  const actions = [...new Set([...(existing?.actions ?? []), ...steps.map(({ actionId }) => actionId)])];
  const isOpen = (position: Position) => !isReserved(reserved)(position);
  const placedAt = (position: Position, bundle: Token[]) => {
    const hero = { heroClass: first.heroClass, position, tokens: existing?.tokens ?? [], statuses: existing?.statuses ?? [], actions };
    return withHeroTokens(withHero(rest, hero), first.heroClass, bundle);
  };
  const places = shuffled(random, freePositions(rest).filter(isOpen));
  for (const position of places) {
    for (const bundle of poisedTokenBundles(first.actionId)) {
      const candidate = placedAt(position, bundle);
      if (isReady(startOf(candidate))) {
        return candidate;
      }
    }
  }
  const nearMotif = places.filter((position) => reserved.some((tile) => distanceBetween(tile, position) <= MOTIF_REACH));
  const farFromMotif = places.filter((position) => !nearMotif.includes(position));
  let furthest: StepProblem | undefined;
  for (const position of [...nearMotif, ...farFromMotif].slice(0, POISE_SPOTS_REMEDIED)) {
    const remedied = remediedPoise(random, placedAt(position, []), { isReady, whyNot }, { party, isOpen });
    if (!isStepProblem(remedied)) {
      return remedied;
    }
    furthest = furtherProblem(furthest, remedied);
  }
  return furthest ?? { kind: "unplayable", why: "there is no free spot" };
}

function remediedPoise(
  random: Random,
  level: Level,
  { isReady, whyNot }: Readiness,
  scene: Pick<RemedyScene, "party" | "isOpen">,
  round = 0,
): Level | StepProblem {
  const state = startOf(level);
  const { step, problem } = whyNot(state);
  if (round >= REMEDY_ROUNDS) {
    return problem;
  }
  let closest: { problem: StepProblem; level: Level } | undefined;
  for (const remedy of remediesFor({ ...scene, random, level, state, step }, problem).slice(0, POISE_REMEDIES_TRIED)) {
    const remedied = withRemedy(random, level, remedy);
    if (!remedied) {
      continue;
    }
    const start = startOf(remedied);
    if (isReady(start)) {
      return remedied;
    }
    const next = whyNot(start).problem;
    if (furtherProblem(closest?.problem ?? problem, next) === next) {
      closest = { problem: next, level: remedied };
    }
  }
  return closest ? remediedPoise(random, closest.level, { isReady, whyNot }, scene, round + 1) : problem;
}

function withActionsOnly(level: Level, heroClass: HeroClass, kept: ActionId[]): Level {
  return {
    ...level,
    heroes: level.heroes.map((hero) =>
      hero.heroClass === heroClass ? { ...hero, actions: hero.actions.filter((id) => kept.includes(id)) } : hero,
    ),
  };
}

export function poisedHero(random: Random, level: Level, tool: SequenceStep, clears: Clears, rules: PoiseRules) {
  const alsoReady = rules.alsoReady ?? [];
  const leadIns = alsoReady.length > 0 ? (rules.leadIns ?? []) : [];
  const canFollow = (after: PuzzleState, step: SequenceStep) =>
    roleMoves(after, step).length > 0 || leadIns.some((leadIn) => roleMoves(after, leading(leadIn, step)).length > 0);
  const clearings = (start: PuzzleState) =>
    roleMoves(start, tool)
      .map((move) => applyMove(start, move))
      .filter((after) => clears(start, after));
  const placed = placedHero(random, level, [tool, ...alsoReady, ...leadIns], rules, {
    isReady: (start) =>
      roleMoves(start, tool).some((move) => {
        const after = applyMove(start, move);
        return clears(start, after) && alsoReady.every((step) => canFollow(after, step));
      }),
    whyNot: (start) => {
      const [cleared] = clearings(start);
      if (!cleared) {
        return roleMoves(start, tool).length === 0
          ? { step: tool, problem: stepProblem(start, tool) }
          : { step: tool, problem: { kind: "noFittingMove", why: "none of its moves does the job" } };
      }
      const stuck = alsoReady.find((step) => !canFollow(cleared, step)) ?? tool;
      const problem = stepProblem(cleared, stuck);
      return { step: stuck, problem: { ...problem, why: `afterwards ${describeStep(stuck)}: ${problem.why}` } };
    },
  });
  if (isStepProblem(placed)) {
    return placed;
  }
  const owned = level.heroes.find(({ heroClass }) => heroClass === tool.heroClass)?.actions ?? [];
  return withActionsOnly(placed, tool.heroClass, [...owned, tool.actionId, ...alsoReady.map(({ actionId }) => actionId)]);
}

export function readyHero(random: Random, level: Level, step: SequenceStep, rules: PoiseRules) {
  return placedHero(random, level, [step], rules, {
    isReady: (start) => roleMoves(start, step).length > 0,
    whyNot: (start) => ({ step, problem: stepProblem(start, step) }),
  });
}
