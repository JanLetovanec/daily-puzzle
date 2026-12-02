import type { Position } from "./board";
import type { StatusId } from "./statuses";
import type { RuleText } from "./terms";
import type { Token } from "./tokens";

export type ActionId =
  | "move"
  | "windUp"
  | "charge"
  | "guard"
  | "standGround"
  | "sweep"
  | "shieldBash"
  | "elementalBlade"
  | "smite"
  | "flamingSlash"
  | "shadowBlade"
  | "pound"
  | "slidingShove"
  | "zap"
  | "diagonalMove"
  | "pray"
  | "bless"
  | "haste"
  | "ward"
  | "holyFire"
  | "blessedWater"
  | "hallowedGround"
  | "sneak"
  | "backstab"
  | "blind"
  | "skulk"
  | "dustBomb"
  | "flank";

export type HeroAction = { id: ActionId; name: string; cost?: RuleText; target: RuleText; effect: RuleText };

export type HeroClass = "Fighter" | "Priest" | "Rogue";

export type Hero = {
  id: string;
  name: string;
  heroClass: HeroClass;
  position: Position;
  actions: HeroAction[];
  usedActionIds: ActionId[];
  tokens: Token[];
  statuses: StatusId[];
};

export const dummyFighter: Hero = {
  id: "fighter",
  name: "Fighter",
  heroClass: "Fighter",
  position: { column: 2, row: 3 },
  actions: [
    {
      id: "move",
      name: "Move",
      target: "A free reachable tile up to 2 tiles away.",
      effect: "[[move]] to it.",
    },
    { id: "windUp", name: "Wind Up", target: "Self.", effect: "**Gain** 2 {sword}." },
    {
      id: "charge",
      name: "Charge",
      target: "A visible, reachable monster at least 2 tiles away.",
      effect: "[[move]] to the tile next to it; [[damage|Damage]] it for 1, then [[push|Push 1]].",
    },
    {
      id: "guard",
      name: "Guard",
      target: "Self, with at least 1 {shield}.",
      effect: "**Gain** [[blocking]] status.",
    },
    {
      id: "standGround",
      name: "Stand Ground",
      target: "Self, with at least 1 {shield}.",
      effect: "**Put** 1 {shield} on each adjacent tile; **gain** [[blockingArea]] status.",
    },
    {
      id: "sweep",
      name: "Sweep",
      cost: "1 {sword}.",
      target: "All monsters on the 8 surrounding tiles (need not be visible).",
      effect: "[[damage|Damage]] them for 1.",
    },
    {
      id: "shieldBash",
      name: "Shield Bash",
      cost: "All your {shield} (minimum 1).",
      target: "An adjacent visible monster.",
      effect: "[[push|Push N]], where N is the {shield} paid.",
    },
    {
      id: "elementalBlade",
      name: "Elemental Blade",
      target: "Self.",
      effect: "**Gain** {sword} equal to your most numerous [[element]]. Does not consume it.",
    },
    {
      id: "smite",
      name: "Smite",
      cost: "1 {sword}.",
      target: "Self, with at least 1 {radiance}.",
      effect: "**Gain** [[holy]] status.",
    },
    {
      id: "flamingSlash",
      name: "Flaming Slash",
      cost: "1 {fire}.",
      target: "Self, with at least 2 {fire}.",
      effect: "**Gain** [[flamingBlade]] status.",
    },
    {
      id: "shadowBlade",
      name: "Shadow Blade",
      cost: "1 {darkness}.",
      target: "An adjacent visible monster whose tile on the opposite side from you is free.",
      effect: "[[damage|Damage]] it for 1, then [[teleport]] to the tile on its opposite side.",
    },
    {
      id: "pound",
      name: "Pound",
      cost: "1 {earth}.",
      target: "An adjacent visible monster.",
      effect: "[[push|Push 1]]; if the push is blocked, [[damage|Damage]] it for 2 instead.",
    },
    {
      id: "slidingShove",
      name: "Sliding Shove",
      cost: "1 {ice}.",
      target: "An adjacent visible unit.",
      effect: "[[push|Push 1]]; it keeps sliding while it lands on {ice}.",
    },
    {
      id: "zap",
      name: "Zap",
      cost: "1 {storm}.",
      target: "An adjacent visible tile with {storm}.",
      effect: "[[damage|Damage]] each monster on a tile connected to it through {storm} for 1 (the chain need not be visible).",
    },
  ],
  usedActionIds: [],
  tokens: [],
  statuses: [],
};

export const dummyPriest: Hero = {
  id: "priest",
  name: "Priest",
  heroClass: "Priest",
  position: { column: 3, row: 3 },
  actions: [
    {
      id: "diagonalMove",
      name: "Move",
      target: "A free reachable tile up to 2 tiles away diagonally.",
      effect: "[[move]] to it.",
    },
    { id: "pray", name: "Pray", target: "Self.", effect: "**Gain** 2 {radiance}." },
    {
      id: "bless",
      name: "Bless",
      target: "A [[visible]] tile.",
      effect: "**Put** 1 {radiance} on it and each adjacent tile; a unit on one of those tiles **gains** it instead.",
    },
    {
      id: "haste",
      name: "Haste",
      cost: "1 {radiance}.",
      target: "A [[visible]] hero with {storm} and a used action.",
      effect: "Pick 1 of their used actions and refresh it; they **gain** [[hasted]] status.",
    },
    {
      id: "ward",
      name: "Ward",
      cost: "1 {radiance}.",
      target: "A [[visible]] hero with {shield}.",
      effect: "They **gain** [[blocking]] status.",
    },
    {
      id: "holyFire",
      name: "Holy Fire",
      target: "A [[visible]] tile with {fire}.",
      effect: "**Put** 1 {radiance} on each tile connected to it through {fire}.",
    },
    {
      id: "blessedWater",
      name: "Blessed Water",
      target: "A [[visible]] tile with {ice} and {radiance}.",
      effect: "Consume all its {radiance}; remove all statuses from the tile and the unit on it.",
    },
    {
      id: "hallowedGround",
      name: "Hallowed Ground",
      cost: "1 {radiance}.",
      target: "A [[visible]] empty tile with {earth}.",
      effect: "**Put** 3 {radiance} on it; it gains [[hallowed]] status.",
    },
  ],
  usedActionIds: [],
  tokens: [],
  statuses: [],
};

export const dummyRogue: Hero = {
  id: "rogue",
  name: "Rogue",
  heroClass: "Rogue",
  position: { column: 1, row: 3 },
  actions: [
    {
      id: "move",
      name: "Move",
      target: "A free reachable tile up to 2 tiles away.",
      effect: "[[move]] to it.",
    },
    {
      id: "skulk",
      name: "Skulk",
      target: "A free adjacent tile.",
      effect: "[[move]] to it; then, if you have {darkness}, you must pay 1 {darkness} and refresh Skulk.",
    },
    {
      id: "sneak",
      name: "Sneak",
      cost: "1 {darkness}.",
      target: "A [[visible]] free tile with {darkness}.",
      effect: "[[teleport]] to it.",
    },
    {
      id: "dustBomb",
      name: "Dust Bomb",
      cost: "1 {earth}.",
      target: "A [[visible]] tile.",
      effect: "**Put** 1 {darkness} on it.",
    },
    {
      id: "blind",
      name: "Blind",
      cost: "All your {darkness} (minimum 1).",
      target: "A [[visible]] monster.",
      effect: "It **gains** the {darkness} paid and [[blinded]] status.",
    },
    {
      id: "backstab",
      name: "Backstab",
      cost: "All your {darkness} (minimum 1).",
      target: "An adjacent visible monster.",
      effect: "[[damage|Damage]] it for N, where N is the {darkness} paid.",
    },
    {
      id: "flank",
      name: "Flank",
      target: "An adjacent visible monster with a hero on the tile directly beyond it.",
      effect: "[[damage|Damage]] it for 3.",
    },
  ],
  usedActionIds: [],
  tokens: [],
  statuses: [],
};

export const HERO_TEMPLATES: Record<HeroClass, Hero> = { Fighter: dummyFighter, Priest: dummyPriest, Rogue: dummyRogue };
