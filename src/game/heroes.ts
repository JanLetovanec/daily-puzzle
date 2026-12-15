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
  | "flank"
  | "elementalWalk"
  | "absorb"
  | "magicMissile"
  | "kindle"
  | "spreadFire"
  | "scorch"
  | "searingFlame"
  | "steam"
  | "fanTheFlames"
  | "blastOff"
  | "fireball"
  | "tailwind"
  | "closedCircuit"
  | "strongWind"
  | "electrocute"
  | "teleport"
  | "stormCloud"
  | "overcharge"
  | "scrying"
  | "frostWalk"
  | "chill"
  | "flashFreeze"
  | "freezeGround"
  | "waterStream"
  | "embrittle"
  | "shapeEarth"
  | "root"
  | "ironSkin"
  | "excavate"
  | "stomp"
  | "petrify"
  | "tremorSense";

export type HeroAction = { id: ActionId; name: string; cost?: RuleText; target: RuleText; effect: RuleText };

export type HeroClass = "Fighter" | "Priest" | "Rogue" | "Pyromancer" | "Tempestarius" | "Cryophant" | "Lithurge";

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
      target: "A visible, reachable unit at least 2 tiles away.",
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
      target: "An adjacent visible unit.",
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
      target: "An adjacent visible unit whose tile on the opposite side from you is free.",
      effect: "[[damage|Damage]] it for 1, then [[teleport]] to the tile on its opposite side.",
    },
    {
      id: "pound",
      name: "Pound",
      cost: "1 {earth}.",
      target: "An adjacent visible unit.",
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
      target: "Another [[visible]] unit.",
      effect: "It **gains** the {darkness} paid and [[blinded]] status.",
    },
    {
      id: "backstab",
      name: "Backstab",
      cost: "All your {darkness} (minimum 1).",
      target: "An adjacent visible unit.",
      effect: "[[damage|Damage]] it for N, where N is the {darkness} paid.",
    },
    {
      id: "flank",
      name: "Flank",
      target: "An adjacent visible unit with a hero on the tile directly beyond it.",
      effect: "[[damage|Damage]] it for 3.",
    },
  ],
  usedActionIds: [],
  tokens: [],
  statuses: [],
};

const ELEMENTALIST_ACTIONS: HeroAction[] = [
  {
    id: "elementalWalk",
    name: "Elemental Walk",
    target: "A free reachable tile up to 2 tiles away.",
    effect: "[[move]] to it; take the [[element|Elements]] from each tile you enter.",
  },
  {
    id: "absorb",
    name: "Absorb",
    target: "Self, with an [[element|Element]] on a [[visible]] tile.",
    effect: "Take all [[element|Elements]] from every [[visible]] tile.",
  },
  {
    id: "magicMissile",
    name: "Magic Missile",
    cost: "1 [[element|Element]] of your choice.",
    target: "Another [[visible]] unit.",
    effect: "It **gains** the [[element|Element]] paid.",
  },
];

export const dummyPyromancer: Hero = {
  id: "pyromancer",
  name: "Pyromancer",
  heroClass: "Pyromancer",
  position: { column: 4, row: 3 },
  actions: [
    ...ELEMENTALIST_ACTIONS,
    {
      id: "kindle",
      name: "Kindle",
      target: "A [[visible]] tile, giving a direction.",
      effect: "**Put** 1 {fire} on each [[visible]] tile in that direction.",
    },
    {
      id: "spreadFire",
      name: "Spread Fire",
      cost: "1 {fire}.",
      target: "A [[visible]] tile with {fire}.",
      effect: "**Put** 1 {fire} on each adjacent tile.",
    },
    {
      id: "scorch",
      name: "Scorch",
      cost: "1 {fire}.",
      target: "Another [[visible]] unit with at least 3 {fire}.",
      effect: "[[damage|Damage]] it for 2, then consume all {fire} it has.",
    },
    {
      id: "searingFlame",
      name: "Searing Flame",
      target: "Another [[visible]] unit with {fire} and {radiance}.",
      effect: "All {radiance} it has becomes {darkness} on it; it **gains** [[blinded]] status; [[damage|Damage]] it for 1.",
    },
    {
      id: "steam",
      name: "Steam",
      cost: "1 {fire}.",
      target: "A [[visible]] tile with {ice}.",
      effect: "All its {ice} becomes {darkness}; it gains [[fog]] status.",
    },
    {
      id: "fanTheFlames",
      name: "Fan the Flames",
      cost: "1 {storm}.",
      target: "A [[visible]] tile where it or the unit on it has {fire}.",
      effect: "Double the {fire} on the tile and on the unit on it.",
    },
    {
      id: "blastOff",
      name: "Blast Off",
      cost: "All your {fire} (minimum 1).",
      target:
        "The tile N tiles straight away from an adjacent unit, wall or board edge, where N is your {fire}; " +
        "it stops early at the first obstacle.",
      effect: "[[move]] to it.",
    },
    {
      id: "fireball",
      name: "Fireball",
      cost: "3 {fire}.",
      target: "A [[visible]] tile with a monster on it or next to it.",
      effect: "[[damage|Damage]] each monster on it and on the adjacent tiles for 1 (they need not be visible).",
    },
  ],
  usedActionIds: [],
  tokens: [],
  statuses: [],
};

export const dummyTempestarius: Hero = {
  id: "tempestarius",
  name: "Tempestarius",
  heroClass: "Tempestarius",
  position: { column: 0, row: 3 },
  actions: [
    ...ELEMENTALIST_ACTIONS,
    {
      id: "tailwind",
      name: "Tailwind",
      cost: "1 {storm}.",
      target: "A [[visible]] hero (yourself included).",
      effect: "They **gain** the {storm} paid and [[hasted]] status.",
    },
    {
      id: "closedCircuit",
      name: "Closed Circuit",
      target:
        "A tile with {earth} in a straight line from you, then another tile in a straight line in a different direction " +
        "(neither needs to be visible; walls stop the lines, units don't).",
      effect: "**Put** 1 {storm} on your tile and on each tile between you and the two targets (not on the targets).",
    },
    {
      id: "strongWind",
      name: "Strong Wind",
      cost: "1 {storm}.",
      target: "A [[visible]] unit, then a free tile next to it.",
      effect: "[[push|Push 1]] it onto that tile.",
    },
    {
      id: "electrocute",
      name: "Electrocute",
      cost: "1 {storm}.",
      target: "A [[visible]] monster with {ice} and {storm}.",
      effect:
        "It and each monster on a tile connected to it through {storm} lose all {sword} and {arrow} they have and " +
        "**gain** [[electrocuted]] status.",
    },
    {
      id: "teleport",
      name: "Teleport",
      target: "A free tile connected to your tile through {storm} (need not be visible).",
      effect: "[[teleport]] to it.",
    },
    {
      id: "stormCloud",
      name: "Storm Cloud",
      cost: "1 {storm}.",
      target: "A [[visible]] tile where it or the unit on it has {darkness}.",
      effect: "**Put** 1 {ice} and 1 {storm} on the tile.",
    },
    {
      id: "overcharge",
      name: "Overcharge",
      cost: "1 {storm} and 1 {fire}.",
      target: "A [[visible]] hero (yourself included) with at least 3 {storm}.",
      effect:
        "Remove all {storm} they have; they [[damage|Damage]] each monster on the 8 surrounding tiles for 1; " +
        "**put** 1 {storm} on each of those tiles. If a monster dies, pick 1 of their used actions to refresh.",
    },
  ],
  usedActionIds: [],
  tokens: [],
  statuses: [],
};

export const dummyCryophant: Hero = {
  id: "cryophant",
  name: "Cryophant",
  heroClass: "Cryophant",
  position: { column: 2, row: 3 },
  actions: [
    ...ELEMENTALIST_ACTIONS,
    {
      id: "scrying",
      name: "Scrying",
      cost: "1 {ice}.",
      target: "Self, with at least 2 {ice}.",
      effect: "**Gain** [[scrying]] status.",
    },
    {
      id: "frostWalk",
      name: "Frost Walk",
      target: "A free reachable tile up to 2 tiles away.",
      effect: "**Put** 1 {ice} on your tile, then [[move]] to the target, putting 1 {ice} on each tile you enter.",
    },
    {
      id: "chill",
      name: "Chill",
      target: "A [[visible]] tile (your own included).",
      effect: "**Put** 1 {ice} on it. If it or its unit already has {ice}, put 2 instead and **gain** 1 {ice}.",
    },
    {
      id: "flashFreeze",
      name: "Flash Freeze",
      cost: "2 {ice}.",
      target: "A [[visible]] unit (yourself included) with at least 3 {ice} (on it and its tile), counted before paying.",
      effect: "It **gains** [[frozen]] status.",
    },
    {
      id: "freezeGround",
      name: "Freeze Ground",
      cost: "1 {earth} and 1 {ice}.",
      target: "A [[visible]] tile with {ice}.",
      effect: "It and each tile connected to it through {ice} **gain** [[slippery]] status.",
    },
    {
      id: "waterStream",
      name: "Water Stream",
      cost: "All your {ice} (minimum 1).",
      target: "A [[visible]] tile with {ice}, then a unit next to it (yourself included; need not be visible).",
      effect: "[[push|Push]] the unit N tiles straight away from that tile, where N is the {ice} paid.",
    },
    {
      id: "embrittle",
      name: "Embrittle",
      cost: "1 {ice}.",
      target: "A [[visible]] monster with {ice} (on it or its tile).",
      effect: "It **gains** [[brittle]] status.",
    },
  ],
  usedActionIds: [],
  tokens: [],
  statuses: [],
};

export const dummyLithurge: Hero = {
  id: "lithurge",
  name: "Lithurge",
  heroClass: "Lithurge",
  position: { column: 2, row: 3 },
  actions: [
    ...ELEMENTALIST_ACTIONS,
    {
      id: "shapeEarth",
      name: "Shape Earth",
      cost: "1 {earth}.",
      target: "A [[visible]] free tile.",
      effect: "**Put** the {earth} paid on it; it gains [[wall]] status.",
    },
    {
      id: "root",
      name: "Root",
      cost: "1 {earth}.",
      target: "A [[visible]] unit (yourself included) with {earth} (on it or its tile).",
      effect: "It **gains** [[rooted]] status.",
    },
    {
      id: "ironSkin",
      name: "Iron Skin",
      cost: "All your {earth} (minimum 1).",
      target: "A [[visible]] hero (yourself included).",
      effect: "They **gain** 1 {earth}, N {shield} (N is the {earth} paid), [[rooted]] and [[blocking]] status.",
    },
    {
      id: "excavate",
      name: "Excavate",
      target: "Self, next to a [[wall|Wall]], board wall or board edge.",
      effect: "**Put** 1 {earth} on your tile for each adjacent [[wall|Wall]], board wall and board edge (units don't count).",
    },
    {
      id: "stomp",
      name: "Stomp",
      cost: "1 {earth}.",
      target: "Your tile or a free adjacent tile (only your tile while [[rooted]]).",
      effect:
        "[[move]] to it, if it isn't yours; **put** 1 {earth} on each adjacent tile; [[push|Push 1]] each adjacent unit " +
        "away from you, all at once.",
    },
    {
      id: "petrify",
      name: "Petrify",
      cost: "1 {earth}.",
      target: "A [[visible]] monster with at least as much {earth} as its HP (on it and its tile).",
      effect: "It dies (not an attack); its {earth} goes to its tile, which gains [[wall]] status.",
    },
    {
      id: "tremorSense",
      name: "Tremor Sense",
      cost: "1 {earth}.",
      target: "Self, with at least 2 {earth}.",
      effect: "**Gain** [[tremorSense]] status.",
    },
  ],
  usedActionIds: [],
  tokens: [],
  statuses: [],
};

export const HERO_TEMPLATES: Record<HeroClass, Hero> = {
  Fighter: dummyFighter,
  Priest: dummyPriest,
  Rogue: dummyRogue,
  Pyromancer: dummyPyromancer,
  Tempestarius: dummyTempestarius,
  Cryophant: dummyCryophant,
  Lithurge: dummyLithurge,
};
