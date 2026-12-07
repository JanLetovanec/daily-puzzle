import { ACTION_RULES } from "../actions";
import { DIAGONAL_DIRECTIONS, ROOK_DIRECTIONS, samePosition, type Position } from "../board";
import { HERO_TEMPLATES, type ActionId, type HeroClass } from "../heroes";
import { changeTileTokens, changeUnitTokens, puzzleFromLevel, settledLevel, type Level, type PlacedHero } from "../level";
import { MAX_MONSTER_HP, type MonsterKind } from "../monsters";
import type { PuzzleState } from "../puzzle";
import type { Token, TokenType } from "../tokens";
import { freePositions, rayFrom } from "./boardEdits";
import {
  ACTION_TRAITS,
  BLINDING_ACTIONS,
  DEFENSIVE_ACTIONS,
  DISARMING_ACTIONS,
  PRODUCED_TOKEN,
  TILE_TOKEN_ACTIONS,
} from "./feasibility";
import type { MotifCheck } from "./fill";
import { applyMove, tryMove, type Move } from "./moves";
import { pick, shuffled, type Random } from "./random";
import { roleMoves, type SequenceStep } from "./sequence";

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
};

export type Rollout = { level: Level; line: Move[] };

export type KeptOff = { heroClass: HeroClass; types: TokenType[] };

export type RolloutRules = { reserved: Position[]; keptOff?: KeptOff[] };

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
const MONSTER_SPOTS_TRIED = 8;
const PLAIN_MONSTER_KINDS: MonsterKind[] = ["goblin", "imp", "ogre"];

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

export function neededTokens(actionId: ActionId): TokenType[] {
  const { cost } = ACTION_RULES[actionId];
  return [...new Set([...(cost ? [cost.type] : []), ...ACTION_TRAITS[actionId].needs])];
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

export function isReserved(reserved: Position[]) {
  return (position: Position) => reserved.some((taken) => samePosition(taken, position));
}

function replayed(level: Level, line: Move[]) {
  return line.reduce<PuzzleState | undefined>(
    (state, move) => state && tryMove(state, move),
    puzzleFromLevel(settledLevel(level)),
  );
}

function withCoreActions(level: Level, core: SequenceStep[]): Level {
  const actionsOf = (heroClass: HeroClass, owned: ActionId[]) => [
    ...new Set([...owned, ...core.filter((step) => step.heroClass === heroClass).map(({ actionId }) => actionId)]),
  ];
  return { ...level, heroes: level.heroes.map((hero) => ({ ...hero, actions: actionsOf(hero.heroClass, hero.actions) })) };
}

function isKeptOff({ keptOff = [] }: RolloutRules, heroClass: HeroClass, bundle: Token[]) {
  return keptOff.some((kept) => kept.heroClass === heroClass && bundle.some(({ type }) => kept.types.includes(type)));
}

function heroBundles(rules: RolloutRules, step: SequenceStep) {
  return poisedTokenBundles(step.actionId).filter((bundle) => !isKeptOff(rules, step.heroClass, bundle));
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
    heroBundles(rules, step).map((tokens) =>
      withCoreActions(withHero(level, { heroClass: step.heroClass, position, tokens, statuses: [], actions: [] }), core),
    ),
  );
}

function withHeroTokens(level: Level, heroClass: HeroClass, bundle: Token[]) {
  const hero = level.heroes.find((placed) => placed.heroClass === heroClass);
  return hero ? bundle.reduce((topped, { type, count }) => changeUnitTokens(topped, hero.position, type, count), level) : level;
}

function withTileTokens(level: Level, position: Position, bundle: Token[]) {
  return bundle.reduce((topped, { type, count }) => changeTileTokens(topped, position, type, count), level);
}

function rolledMove(random: Random, level: Level, line: Move[], step: SequenceStep) {
  const state = replayed(level, line);
  const move = state && pick(random, roleMoves(state, step));
  const after = state && move && applyMove(state, move);
  return move && after && !after.failure ? move : undefined;
}

function withPlainMonster(random: Random, level: Level, position: Position): Level {
  const kind = pick(random, PLAIN_MONSTER_KINDS) ?? "ogre";
  return { ...level, monsters: [...level.monsters, { kind, position, hp: MAX_MONSTER_HP, tokens: [] }] };
}

function monsterSpots(random: Random, level: Level, line: Move[], step: SequenceStep, reserved: Position[]) {
  const hero = replayed(level, line)?.heroes.find(({ heroClass }) => heroClass === step.heroClass);
  const near = hero ? [...ROOK_DIRECTIONS, ...DIAGONAL_DIRECTIONS].flatMap((direction) => rayFrom(hero.position, direction)) : [];
  const open = freePositions(level, near).filter((place) => !isReserved(reserved)(place));
  return shuffled(random, open).slice(0, MONSTER_SPOTS_TRIED);
}

function preparations(random: Random, placed: Level, line: Move[], step: SequenceStep, rules: RolloutRules): Level[] {
  const onHero = heroBundles(rules, step);
  const underHero = poisedTokenBundles(step.actionId).filter((bundle) => bundle.length > 0);
  const withMonsters = monsterSpots(random, placed, line, step, rules.reserved).map((spot) =>
    withPlainMonster(random, placed, spot),
  );
  return [placed, ...withMonsters].flatMap((level) => {
    const standing = replayed(level, line)?.heroes.find(({ heroClass }) => heroClass === step.heroClass)?.position;
    const isOpen = standing !== undefined && !isReserved(rules.reserved)(standing);
    return [
      ...onHero.map((bundle) => withHeroTokens(level, step.heroClass, bundle)),
      ...(isOpen ? underHero.map((bundle) => withTileTokens(level, standing, bundle)) : []),
    ];
  });
}

function triedStep(random: Random, level: Level, line: Move[], step: SequenceStep, core: SequenceStep[], rules: RolloutRules) {
  const choices = heroChoices(random, level, step, core, rules);
  const [placed] = choices;
  const candidates = [...choices.slice(0, HERO_CHOICES_TRIED), ...(placed ? preparations(random, placed, line, step, rules) : [])];
  for (const candidate of candidates) {
    const move = rolledMove(random, candidate, line, step);
    if (move) {
      return { level: candidate, move };
    }
  }
  return undefined;
}

function rolledStep(random: Random, level: Level, line: Move[], step: SequenceStep, core: SequenceStep[], rules: RolloutRules) {
  for (let attempt = 0; attempt < STEP_ATTEMPTS; attempt++) {
    const tried = triedStep(random, level, line, step, core, rules);
    if (tried) {
      return tried;
    }
  }
  return undefined;
}

function rolledOut(random: Random, base: Level, steps: SequenceStep[], rules: RolloutRules): Rollout | undefined {
  let level = withCoreActions(base, steps);
  const line: Move[] = [];
  for (const step of steps) {
    const rolled = rolledStep(random, level, line, step, steps, rules);
    if (!rolled) {
      return undefined;
    }
    level = rolled.level;
    line.push(rolled.move);
  }
  return { level, line };
}

export function rolledOutInto<Result>(
  random: Random,
  base: Level,
  steps: SequenceStep[],
  rules: RolloutRules,
  finished: (rollout: Rollout) => Result | undefined,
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
): Rollout | undefined {
  return rolledOutInto(random, base, steps, rules, (rolled) => (isSound(rolled) ? rolled : undefined));
}

export function worksAtStart(state: PuzzleState, tool: SequenceStep, clears: Clears) {
  return roleMoves(state, tool).some((move) => clears(state, applyMove(state, move)));
}

function placedHero(
  random: Random,
  level: Level,
  steps: SequenceStep[],
  reserved: Position[],
  isReady: (start: PuzzleState) => boolean,
): PlacedHero | undefined {
  const [first] = steps;
  if (!first) {
    return undefined;
  }
  const places = freePositions(level).filter((position) => !isReserved(reserved)(position));
  const actions = steps.map(({ actionId }) => actionId);
  for (const position of shuffled(random, places)) {
    for (const tokens of poisedTokenBundles(first.actionId)) {
      const hero = { heroClass: first.heroClass, position, tokens, statuses: [], actions };
      if (isReady(puzzleFromLevel(settledLevel(withHero(level, hero))))) {
        return hero;
      }
    }
  }
  return undefined;
}

export function poisedHero(
  random: Random,
  level: Level,
  tool: SequenceStep,
  clears: Clears,
  reserved: Position[],
  alsoReady: SequenceStep[] = [],
): PlacedHero | undefined {
  return placedHero(
    random,
    level,
    [tool, ...alsoReady],
    reserved,
    (start) => worksAtStart(start, tool, clears) && alsoReady.every((step) => roleMoves(start, step).length > 0),
  );
}

export function readyHero(random: Random, level: Level, step: SequenceStep, reserved: Position[]) {
  return placedHero(random, level, [step], reserved, (start) => roleMoves(start, step).length > 0);
}
