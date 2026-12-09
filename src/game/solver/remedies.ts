import { ACTION_RULES } from "../actions";
import {
  DIAGONAL_DIRECTIONS,
  ROOK_DIRECTIONS,
  allPositions,
  samePosition,
  surroundingPositions,
  type Position,
} from "../board";
import { harmedBy } from "../combat";
import type { HeroClass } from "../heroes";
import { changeTileTokens, changeUnitTokens, hasWall, type Level } from "../level";
import { MAX_MONSTER_HP, type MonsterKind } from "../monsters";
import { tokensOnTile, unitAt, type PuzzleState } from "../puzzle";
import { countOf, type TokenType } from "../tokens";
import { isTaken, rayFrom } from "./boardEdits";
import { ACTION_TRAITS } from "./feasibility";
import { pick, shuffled, type Random } from "./random";
import { describeStuck, howStepIsStuck, type SequenceStep } from "./sequence";
import type { SetupPiece } from "./setups";

export type StepProblem =
  | { kind: "unplayable" | "noTarget" | "noFittingMove" | "harmed" | "breaksMotif"; why: string }
  | { kind: "cannotPay"; why: string; token: TokenType };

export type Remedy = { gifts: SetupPiece[]; count: number };

export type RemedyScene = {
  random: Random;
  level: Level;
  state: PuzzleState;
  step: SequenceStep;
  party: HeroClass[];
  isOpen: (position: Position) => boolean;
};

const PROGRESS: Record<StepProblem["kind"], number> = {
  unplayable: 0,
  cannotPay: 1,
  noTarget: 2,
  noFittingMove: 3,
  harmed: 4,
  breaksMotif: 5,
};
const GIFT_COUNTS = [1, 2];
const TILES_TRIED = 6;
const MONSTER_SPOTS_TRIED = 6;
const NEW_HERO_SPOTS_TRIED = 3;
const RELOCATIONS_TRIED = 6;
const OTHER_HERO_RELOCATIONS_TRIED = 2;
const PLAIN_MONSTER_KINDS: MonsterKind[] = ["goblin", "imp", "ogre"];

export function isStepProblem(value: object): value is StepProblem {
  return "kind" in value && "why" in value;
}

export function stepProblem(state: PuzzleState | undefined, step: SequenceStep, after?: PuzzleState): StepProblem {
  if (!state) {
    return { kind: "unplayable", why: "the earlier moves no longer play" };
  }
  if (after) {
    return after.failure
      ? { kind: "harmed", why: `its move gets a hero harmed by ${harmedBy(after, after.failure)}` }
      : { kind: "breaksMotif", why: "its move breaks the motif" };
  }
  const stuck = howStepIsStuck(state, step);
  const why = describeStuck(stuck, step);
  const { cost } = ACTION_RULES[step.actionId];
  switch (stuck) {
    case "cannotPay":
      return cost ? { kind: "cannotPay", why, token: cost.type } : { kind: "unplayable", why };
    case "ready":
    case "noTarget":
      return { kind: "noTarget", why };
    case "noFittingMove":
      return { kind: "noFittingMove", why };
    default:
      return { kind: "unplayable", why };
  }
}

export function furtherProblem(first: StepProblem | undefined, second: StepProblem | undefined) {
  return !first || (second && PROGRESS[second.kind] > PROGRESS[first.kind]) ? second : first;
}

function standingOf({ state, step }: RemedyScene) {
  return state.heroes.find(({ heroClass }) => heroClass === step.heroClass)?.position;
}

function isVacant({ level, state, isOpen }: RemedyScene) {
  return (position: Position) => isOpen(position) && !isTaken(level, position) && !unitAt(state, position);
}

function reachOf(position: Position | undefined) {
  return position ? [...ROOK_DIRECTIONS, ...DIAGONAL_DIRECTIONS].flatMap((direction) => rayFrom(position, direction)) : [];
}

function payingRemedies(scene: RemedyScene, type: TokenType): Remedy[] {
  const { heroClass } = scene.step;
  const standing = standingOf(scene);
  const underHero = standing && scene.isOpen(standing) ? [standing] : [];
  return GIFT_COUNTS.flatMap((count) => [
    { gifts: [{ kind: "held", type, heroClass }], count },
    ...underHero.map((position): Remedy => ({ gifts: [{ kind: "token", type, position }], count })),
  ]);
}

function tileTokenRemedies(scene: RemedyScene, needs: TokenType[]): Remedy[] {
  const tiles = [...scene.state.monsters.map(({ position }) => position), ...reachOf(standingOf(scene))];
  return shuffled(scene.random, tiles)
    .filter((position) => !hasWall(scene.level, position))
    .slice(0, TILES_TRIED)
    .map((position) => ({
      gifts: needs
        .filter((type) => countOf(tokensOnTile(scene.state, position), type) === 0)
        .map((type): SetupPiece => ({ kind: "token", type, position })),
      count: 1,
    }))
    .filter(({ gifts }) => gifts.length > 0);
}

function heldTokenRemedies({ state }: RemedyScene, needs: TokenType[]): Remedy[] {
  return state.heroes.map(({ heroClass }) => ({
    gifts: needs.map((type): SetupPiece => ({ kind: "held", type, heroClass })),
    count: 1,
  }));
}

function newHeroRemedies(scene: RemedyScene, needs: TokenType[]): Remedy[] {
  const absent = scene.party.filter((heroClass) => !scene.state.heroes.some((hero) => hero.heroClass === heroClass));
  const spots = reachOf(standingOf(scene)).filter(isVacant(scene));
  return absent.flatMap((heroClass) =>
    shuffled(scene.random, spots)
      .slice(0, NEW_HERO_SPOTS_TRIED)
      .map((position) => ({
        gifts: [
          { kind: "hero", heroClass, position },
          ...needs.map((type): SetupPiece => ({ kind: "held", type, heroClass })),
        ],
        count: 1,
      })),
  );
}

function monsterRemedies(scene: RemedyScene): Remedy[] {
  const standing = standingOf(scene);
  const beside = standing ? surroundingPositions(standing).filter(isVacant(scene)) : [];
  const further = reachOf(standing).filter((position) => isVacant(scene)(position) && !beside.some(isAt(position)));
  return [...beside, ...shuffled(scene.random, further).slice(0, MONSTER_SPOTS_TRIED)].map((position) => ({
    gifts: [{ kind: "monster", position }],
    count: 1,
  }));
}

function isAt(position: Position) {
  return (other: Position) => samePosition(other, position);
}

function relocationRemedies(scene: RemedyScene): Remedy[] {
  const vacant = allPositions().filter(isVacant(scene));
  const nearStepper = reachOf(standingOf(scene)).filter(isVacant(scene));
  const moved = (heroClass: HeroClass, spots: Position[], tried: number) =>
    shuffled(scene.random, spots)
      .slice(0, tried)
      .map((position): Remedy => ({ gifts: [{ kind: "hero", heroClass, position }], count: 1 }));
  const others = scene.state.heroes.filter(({ heroClass }) => heroClass !== scene.step.heroClass);
  return [
    ...moved(scene.step.heroClass, vacant, RELOCATIONS_TRIED),
    ...others.flatMap(({ heroClass }) => moved(heroClass, nearStepper, OTHER_HERO_RELOCATIONS_TRIED)),
  ];
}

function targetRemedies(scene: RemedyScene): Remedy[] {
  const needs = ACTION_TRAITS[scene.step.actionId].needs;
  const needing = needs.length > 0;
  return [
    ...(needing ? tileTokenRemedies(scene, needs) : []),
    ...(needing ? heldTokenRemedies(scene, needs) : []),
    ...newHeroRemedies(scene, needs),
    ...monsterRemedies(scene),
  ];
}

export function remediesFor(scene: RemedyScene, problem: StepProblem): Remedy[] {
  switch (problem.kind) {
    case "cannotPay":
      return payingRemedies(scene, problem.token);
    case "noTarget":
    case "noFittingMove":
      return shuffled(scene.random, [...targetRemedies(scene), ...relocationRemedies(scene)]);
    case "harmed":
    case "breaksMotif":
      return relocationRemedies(scene);
    case "unplayable":
      return [];
  }
}

function withGift(random: Random, level: Level, gift: SetupPiece, count: number): Level | undefined {
  switch (gift.kind) {
    case "held": {
      const hero = level.heroes.find(({ heroClass }) => heroClass === gift.heroClass);
      return hero && changeUnitTokens(level, hero.position, gift.type, count);
    }
    case "token":
      return hasWall(level, gift.position) ? undefined : changeTileTokens(level, gift.position, gift.type, count);
    case "hero": {
      if (isTaken(level, gift.position)) {
        return undefined;
      }
      const placed = level.heroes.some(({ heroClass }) => heroClass === gift.heroClass);
      const newcomer = { heroClass: gift.heroClass, position: gift.position, tokens: [], statuses: [], actions: [] };
      return placed
        ? {
            ...level,
            heroes: level.heroes.map((hero) => (hero.heroClass === gift.heroClass ? { ...hero, position: gift.position } : hero)),
          }
        : { ...level, heroes: [...level.heroes, newcomer] };
    }
    case "monster": {
      const kind = pick(random, PLAIN_MONSTER_KINDS) ?? "ogre";
      const monster = { kind, position: gift.position, hp: MAX_MONSTER_HP, tokens: [] };
      return isTaken(level, gift.position) ? undefined : { ...level, monsters: [...level.monsters, monster] };
    }
    case "protected":
    case "blocker":
      return undefined;
  }
}

export function withRemedy(random: Random, level: Level, { gifts, count }: Remedy) {
  return gifts.reduce<Level | undefined>((current, gift) => current && withGift(random, current, gift, count), level);
}
