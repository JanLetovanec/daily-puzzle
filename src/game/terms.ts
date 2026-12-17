import type { StatusId, TileStatusId } from "./statuses";

// Rule text markup: {token} shows a tappable token, [[term]] or [[term|label]] a tappable term, **text** plain bold.
export type RuleText = string;

export type TermId =
  | "move"
  | "damage"
  | "push"
  | "teleport"
  | "element"
  | "visible"
  | StatusId
  | TileStatusId;

export type Term = { name: string; text: RuleText } | { name: string; effect: RuleText; ends: RuleText };

export const TERMS: Record<TermId, Term> = {
  move: { name: "Move", text: "Go to the target tile one step at a time; everything resolves after each step." },
  damage: {
    name: "Damage N",
    text: "Deal N damage to the target. A hero hit without protection is slain, failing the puzzle.",
  },
  push: {
    name: "Push N",
    text:
      "Move the unit N tiles in a straight line, away from you unless the action names a direction. " +
      "Stops dead at the first obstacle; no damage.",
  },
  teleport: { name: "Teleport", text: "Go straight to the target tile; the tiles in between trigger nothing." },
  element: { name: "Element", text: "Any token of {earth}, {ice}, {fire} or {storm}." },
  visible: {
    name: "Visible",
    text:
      "Your own tile, or a tile in a straight line (rook's move) up to and including the first unit or wall in the way. " +
      "A [[fog|Fog]] tile blocks the line before it; from inside Fog only your own tile is visible.",
  },
  blocking: {
    name: "Blocking",
    effect: "Damage to you consumes 1 {shield} instead of failing the puzzle.",
    ends: "When you have no {shield}.",
  },
  blockingArea: {
    name: "Blocking Area",
    effect: "As [[blocking]], and heroes on adjacent tiles may consume {shield} from their tile instead of failing.",
    ends: "When you have no {shield} or leave your tile (even when pushed).",
  },
  holy: {
    name: "Holy",
    effect: "Your attacks deal double damage (every hit of the attack) and each costs all your {radiance}.",
    ends: "When you have no {radiance}.",
  },
  flamingBlade: {
    name: "Flaming Blade",
    effect: "Your attacks deal extra damage equal to the {fire} the target has (on it and its tile).",
    ends: "When you have no {fire}.",
  },
  hasted: {
    name: "Hasted",
    effect: "Each time you [[move]], you then move 1 extra tile in the same direction (stops at obstacles, like a [[push|push]]).",
    ends: "When you have no {storm}.",
  },
  retaliate: {
    name: "Retaliate",
    effect:
      "When an attack damages you and you survive, at the end of the attacker's action: if the attacker is " +
      "[[visible|visible]] and adjacent, **Cost** 1 {sword}; " +
      "[[damage|Damage]] it for 1.",
    ends: "When you have no {sword}.",
  },
  overwatch: {
    name: "Overwatch",
    effect:
      "When a hero becomes spotted by you, or enters a tile while spotted, **Cost** 1 {arrow}; " +
      "[[damage|Damage]] that hero for 1. Spotted: [[visible|visible]] to you and has {radiance} (on itself or its tile), " +
      "so a unit stepping out of the way, lifting Fog or lighting a hero in view also counts.",
    ends: "When you have no {arrow}.",
  },
  fireBurst: {
    name: "Fire Burst",
    effect: "When you die, [[damage|Damage]] each adjacent unit for 3 (need not be visible).",
    ends: "When you have no {fire}.",
  },
  evasive: {
    name: "Evasive",
    effect:
      "At the end of a hero's action, if that hero is adjacent, [[move]] 1 tile directly away from them " +
      "(never sideways; if that tile is blocked, nothing happens).",
    ends: "Never.",
  },
  nocturnal: {
    name: "Nocturnal",
    effect:
      "While you have {darkness}, you and your tile are not [[visible|visible]] ([[tremorSense|Tremor Sense]] and " +
      "[[scrying|Scrying]] still see you). Each time {radiance} reaches you or your tile (also by entering a tile), " +
      "take 3 damage for each {radiance} left after alchemy (not an attack).",
    ends: "Never.",
  },
  spiritWard: {
    name: "Spirit Ward",
    effect: "Other monsters adjacent to you are immune to damage. [[frozen|Frozen]] stops it.",
    ends: "When you have no {shield}.",
  },
  spew: {
    name: "Spew",
    effect:
      "At the end of each hero's action, each tile without [[darkOoze|Dark Ooze]] that is adjacent to you or to a " +
      "Dark Ooze tile (never a wall) gains Dark Ooze if the tile has {darkness}; otherwise **put** 1 {darkness} on it. " +
      "Left alone, the ooze covers the board.",
    ends: "Never.",
  },
  blinded: {
    name: "Blinded",
    effect:
      "Nothing is [[visible|visible]] to you, so you cannot attack or target anything that needs to be visible. " +
      "[[tremorSense|Tremor Sense]] still works.",
    ends: "When you have no {darkness}.",
  },
  electrocuted: {
    name: "Electrocuted",
    effect:
      "Whenever you are damaged, every other unit with Electrocuted takes the same damage. That shared damage does not " +
      "spread again, but damage it causes does (e.g. a [[fireBurst|Fire Burst]] from a monster it kills).",
    ends: "When you have no {storm}.",
  },
  frozen: {
    name: "Frozen",
    effect:
      "You cannot act: no actions and no reactions. You are immune to all damage, but attacks and reactions still " +
      "target you and pay their costs. Counts as neutralised.",
    ends: "When you have no {ice}.",
  },
  brittle: {
    name: "Brittle",
    effect: "Each time you take damage, from any source, you take 1 more (after the attacker's bonuses).",
    ends: "When you have no {ice}.",
  },
  scrying: {
    name: "Scrying",
    effect:
      "Every tile with {ice} on it or on its unit is [[visible|visible]] to you, wherever it is and even in [[fog|Fog]]. " +
      "Others still see as usual. [[blinded|Blinded]] overrides it.",
    ends: "When you have no {ice}.",
  },
  rooted: {
    name: "Rooted",
    effect:
      "You cannot use actions that [[move]] or [[teleport]] you. When anything else would move you (a push, a Rat " +
      "fleeing), you stay and take 1 damage. A unit that would enter your tile (pushed, sliding or a Hasted step) " +
      "takes 1 damage (you take none). Both are attacks by whoever pushed (by the mover, for its own Move).",
    ends: "When you have no {earth}.",
  },
  tremorSense: {
    name: "Tremor Sense",
    effect:
      "Every tile in your row and column, and any unit on it, is [[visible|visible]] to you; nothing blocks these lines " +
      "(units, walls, [[fog|Fog]]). [[blinded|Blinded]] does not affect it.",
    ends: "When you have no {earth}.",
  },
  hallowed: {
    name: "Hallowed",
    effect: "Whenever a monster enters this tile, it takes damage equal to the {radiance} on the tile.",
    ends: "When the tile has no {radiance}.",
  },
  fog: {
    name: "Fog",
    effect:
      "This tile and any unit on it are not [[visible|visible]], and a unit on it sees only its own tile. " +
      "Units still walk through it.",
    ends: "When the tile has no {darkness}.",
  },
  darkOoze: {
    name: "Dark Ooze",
    effect: "When a hero enters this tile, it takes 1 damage. A hero already here when the ooze arrives is unharmed.",
    ends: "When the tile has no {darkness}.",
  },
  wall: {
    name: "Wall",
    effect:
      "Acts exactly like a board wall: units cannot enter it, pushes stop before it, and lines of sight stop before it, " +
      "so it and its tokens are not [[visible|visible]].",
    ends: "When the tile has no {earth}.",
  },
  slippery: {
    name: "Slippery",
    effect:
      "Whenever a unit [[move|moves]] into this tile, it slides 1 extra tile in the same direction (stops at obstacles, " +
      "like a [[push|push]]). The slide is free and the move carries on afterwards; it slides again off another " +
      "Slippery tile.",
    ends: "When the tile has no {ice}.",
  },
};
