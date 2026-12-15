import { ACTION_RULES } from "../actions";
import { DIAGONAL_DIRECTIONS, ROOK_DIRECTIONS, samePosition, type Position } from "../board";
import type { ActionId } from "../heroes";
import type { TokenType } from "../tokens";
import { describeStep, directionName, type SequenceStep } from "./sequence";

export type ActionAim = "self" | "line" | "diagonal" | "anyone";

export type ActionTraits = { aim: ActionAim; attacks: boolean; pushes: boolean; needs: TokenType[] };

export const ACTION_TRAITS: Record<ActionId, ActionTraits> = {
  move: { aim: "line", attacks: false, pushes: false, needs: [] },
  diagonalMove: { aim: "diagonal", attacks: false, pushes: false, needs: [] },
  pray: { aim: "self", attacks: false, pushes: false, needs: [] },
  bless: { aim: "line", attacks: false, pushes: false, needs: [] },
  haste: { aim: "anyone", attacks: false, pushes: false, needs: ["storm"] },
  ward: { aim: "anyone", attacks: false, pushes: false, needs: ["shield"] },
  holyFire: { aim: "line", attacks: false, pushes: false, needs: ["fire"] },
  blessedWater: { aim: "line", attacks: false, pushes: false, needs: ["ice", "radiance"] },
  hallowedGround: { aim: "line", attacks: false, pushes: false, needs: ["earth"] },
  windUp: { aim: "self", attacks: false, pushes: false, needs: [] },
  elementalBlade: { aim: "self", attacks: false, pushes: false, needs: ["earth", "ice", "fire", "storm"] },
  charge: { aim: "line", attacks: true, pushes: true, needs: [] },
  guard: { aim: "self", attacks: false, pushes: false, needs: ["shield"] },
  standGround: { aim: "self", attacks: false, pushes: false, needs: ["shield"] },
  smite: { aim: "self", attacks: false, pushes: false, needs: ["radiance"] },
  flamingSlash: { aim: "self", attacks: false, pushes: false, needs: ["fire"] },
  sweep: { aim: "self", attacks: true, pushes: false, needs: [] },
  shieldBash: { aim: "line", attacks: false, pushes: true, needs: [] },
  shadowBlade: { aim: "line", attacks: true, pushes: false, needs: [] },
  pound: { aim: "line", attacks: true, pushes: true, needs: [] },
  slidingShove: { aim: "line", attacks: false, pushes: true, needs: ["ice"] },
  zap: { aim: "line", attacks: true, pushes: false, needs: ["storm"] },
  skulk: { aim: "line", attacks: false, pushes: false, needs: [] },
  sneak: { aim: "line", attacks: false, pushes: false, needs: ["darkness"] },
  dustBomb: { aim: "line", attacks: false, pushes: false, needs: [] },
  blind: { aim: "line", attacks: false, pushes: false, needs: [] },
  backstab: { aim: "line", attacks: true, pushes: false, needs: [] },
  flank: { aim: "line", attacks: true, pushes: false, needs: [] },
  elementalWalk: { aim: "line", attacks: false, pushes: false, needs: [] },
  absorb: { aim: "self", attacks: false, pushes: false, needs: [] },
  magicMissile: { aim: "line", attacks: false, pushes: false, needs: ["earth", "ice", "fire", "storm"] },
  kindle: { aim: "line", attacks: false, pushes: false, needs: [] },
  spreadFire: { aim: "line", attacks: false, pushes: false, needs: ["fire"] },
  scorch: { aim: "line", attacks: true, pushes: false, needs: ["fire"] },
  searingFlame: { aim: "line", attacks: true, pushes: false, needs: ["fire", "radiance"] },
  steam: { aim: "line", attacks: false, pushes: false, needs: ["fire", "ice"] },
  fanTheFlames: { aim: "line", attacks: false, pushes: false, needs: ["storm", "fire"] },
  blastOff: { aim: "line", attacks: false, pushes: false, needs: ["fire"] },
  fireball: { aim: "line", attacks: true, pushes: false, needs: ["fire"] },
  tailwind: { aim: "anyone", attacks: false, pushes: false, needs: ["storm"] },
  closedCircuit: { aim: "line", attacks: false, pushes: false, needs: ["earth"] },
  strongWind: { aim: "line", attacks: false, pushes: true, needs: ["storm"] },
  electrocute: { aim: "line", attacks: false, pushes: false, needs: ["storm", "ice"] },
  teleport: { aim: "line", attacks: false, pushes: false, needs: ["storm"] },
  stormCloud: { aim: "line", attacks: false, pushes: false, needs: ["storm", "darkness"] },
  overcharge: { aim: "anyone", attacks: true, pushes: false, needs: ["storm", "fire"] },
  scrying: { aim: "self", attacks: false, pushes: false, needs: ["ice"] },
  frostWalk: { aim: "line", attacks: false, pushes: false, needs: [] },
  chill: { aim: "line", attacks: false, pushes: false, needs: [] },
  flashFreeze: { aim: "line", attacks: false, pushes: false, needs: ["ice"] },
  freezeGround: { aim: "line", attacks: false, pushes: false, needs: ["earth", "ice"] },
  waterStream: { aim: "line", attacks: false, pushes: true, needs: ["ice"] },
  embrittle: { aim: "line", attacks: false, pushes: false, needs: ["ice"] },
  shapeEarth: { aim: "line", attacks: false, pushes: false, needs: ["earth"] },
  root: { aim: "line", attacks: false, pushes: false, needs: ["earth"] },
  ironSkin: { aim: "anyone", attacks: false, pushes: false, needs: ["earth"] },
  excavate: { aim: "self", attacks: false, pushes: false, needs: [] },
  stomp: { aim: "line", attacks: false, pushes: true, needs: ["earth"] },
  petrify: { aim: "line", attacks: true, pushes: false, needs: ["earth"] },
  tremorSense: { aim: "self", attacks: false, pushes: false, needs: ["earth"] },
};

export const DISARMING_ACTIONS: ReadonlySet<ActionId> = new Set([
  "blessedWater",
  "standGround",
  "charge",
  "shieldBash",
  "pound",
  "slidingShove",
  "blind",
]);

export const DEFENSIVE_ACTIONS: ReadonlySet<ActionId> = new Set(["guard", "standGround", "ward"]);

export const GUARDING_ACTIONS: ReadonlySet<ActionId> = new Set(["guard", "standGround", "ward", "blessedWater", "blind"]);

export const BLINDING_ACTIONS: ReadonlySet<ActionId> = new Set(["blind"]);

export const TILE_TOKEN_ACTIONS: ReadonlySet<ActionId> = new Set([
  "bless",
  "holyFire",
  "hallowedGround",
  "standGround",
  "dustBomb",
]);

export const MOVEMENT_ACTIONS: ReadonlySet<ActionId> = new Set(["move", "diagonalMove", "skulk"]);

export const RELOCATING_ACTIONS: ReadonlySet<ActionId> = new Set([...MOVEMENT_ACTIONS, "sneak", "charge", "shadowBlade"]);

export const TELEPORTING_ACTIONS: ReadonlySet<ActionId> = new Set(["sneak", "shadowBlade"]);

export const PRODUCED_TOKEN: Partial<Record<ActionId, TokenType>> = {
  windUp: "sword",
  elementalBlade: "sword",
  pray: "radiance",
  bless: "radiance",
  holyFire: "radiance",
  standGround: "shield",
  dustBomb: "darkness",
};

export function neededTokens(actionId: ActionId): TokenType[] {
  const { cost } = ACTION_RULES[actionId];
  return [...new Set([...(cost ? [cost.type] : []), ...ACTION_TRAITS[actionId].needs])];
}

function usesToken(actionId: ActionId, type: TokenType) {
  return ACTION_RULES[actionId].cost?.type === type || ACTION_TRAITS[actionId].needs.includes(type);
}

export function benefitsFrom(support: SequenceStep, step: SequenceStep) {
  const produced = PRODUCED_TOKEN[support.actionId];
  if (produced) {
    return usesToken(step.actionId, produced);
  }
  switch (support.actionId) {
    case "smite":
    case "flamingSlash":
      return step.heroClass === support.heroClass && ACTION_TRAITS[step.actionId].attacks;
    case "hallowedGround":
      return ACTION_TRAITS[step.actionId].pushes;
    default:
      return false;
  }
}

export const AIM_DIRECTIONS: Record<ActionAim, Position[]> = {
  self: [],
  line: ROOK_DIRECTIONS,
  diagonal: DIAGONAL_DIRECTIONS,
  anyone: ROOK_DIRECTIONS,
};

const AIM_TEXT: Record<ActionAim, string> = {
  self: "it targets the hero itself",
  line: "it aims north, east, south or west",
  diagonal: "it aims diagonally",
  anyone: "it aims north, east, south or west",
};

function directionProblems(steps: SequenceStep[]) {
  return steps.flatMap((step, index) => {
    const { aim } = ACTION_TRAITS[step.actionId];
    const { direction } = step;
    if (!direction || AIM_DIRECTIONS[aim].some((allowed) => samePosition(allowed, direction))) {
      return [];
    }
    return [`Step ${index + 1} (${describeStep(step)}) cannot aim ${directionName(direction)}: ${AIM_TEXT[aim]}.`];
  });
}

function isSameAction(first: SequenceStep, second: SequenceStep) {
  return first.heroClass === second.heroClass && first.actionId === second.actionId;
}

function repeatProblems(steps: SequenceStep[]) {
  return steps.flatMap((step, index) => {
    const earlier = steps.slice(0, index);
    const previous = earlier.findLastIndex((other) => isSameAction(other, step));
    const isHastedInBetween = earlier.slice(previous + 1).some(({ actionId }) => actionId === "haste");
    if (previous === -1 || isHastedInBetween) {
      return [];
    }
    return [`Step ${index + 1} repeats ${describeStep(step)} with no Haste in between; each action is once per turn.`];
  });
}

function hasteProblems(steps: SequenceStep[]) {
  const [first] = steps;
  return first?.actionId === "haste" ? [`Step 1 (${describeStep(first)}) has nothing to refresh yet.`] : [];
}

function finishProblems(steps: SequenceStep[]) {
  const last = steps.at(-1);
  if (!last || ACTION_TRAITS[last.actionId].attacks) {
    return [];
  }
  const isHallowedInPlay = steps.slice(0, -1).some(({ actionId }) => actionId === "hallowedGround");
  return isHallowedInPlay
    ? []
    : [
        `It ends on ${describeStep(last)}, which cannot kill: the last step must be an attack ` +
          "unless an earlier Hallowed Ground is in play.",
      ];
}

export function sequenceProblems(steps: SequenceStep[]): string[] {
  return [...directionProblems(steps), ...repeatProblems(steps), ...hasteProblems(steps), ...finishProblems(steps)];
}
