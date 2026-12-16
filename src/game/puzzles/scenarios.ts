import type { PuzzleState } from "../puzzle";
import {
  aCryophant,
  aFighter,
  aLithurge,
  aMonster,
  aPriest,
  aPuzzle,
  aPyromancer,
  aRogue,
  aTempestarius,
  aTile,
  at,
  fogAt,
  slipperyAt,
  wallAt,
} from "../testing/testFactory";
import { tokenTestPuzzle } from "./tokenTestPuzzle";

const SCENARIOS: Record<string, PuzzleState> = {
  batShamanToad: aPuzzle({
    heroes: [
      aPriest(at(1, 4), { radiance: 3 }),
      aLithurge(at(0, 1), { earth: 3 }, ["tremorSense"]),
      aFighter(at(3, 4), { sword: 2 }),
    ],
    monsters: [
      { ...aMonster("bat", at(1, 1), 1, { darkness: 1 }, ["nocturnal"]), name: "Bat" },
      { ...aMonster("ogre", at(3, 2), 3, { sword: 1 }, ["retaliate"]), name: "Ogre" },
      { ...aMonster("shaman", at(4, 2), 2, { shield: 1 }, ["spiritWard"]), name: "Shaman" },
      { ...aMonster("toad", at(4, 0), 1, {}, ["spew"]), name: "Poison Toad" },
    ],
    tiles: [aTile(at(2, 1), { radiance: 2 })],
  }),
  blockedPound: aPuzzle({
    heroes: [aFighter(at(2, 3), { earth: 1, sword: 1, storm: 1 })],
    monsters: [aMonster("ogre", at(2, 4), 3), aMonster("rat", at(2, 5), 1)],
  }),
  cryophant: aPuzzle({
    heroes: [aCryophant(at(2, 5), { ice: 8, earth: 2 }), aFighter(at(4, 5), { ice: 3 })],
    monsters: [
      { ...aMonster("ogre", at(2, 2), 3, { ice: 3 }), name: "Ogre" },
      { ...aMonster("goblin", at(0, 5), 2, { ice: 1, arrow: 1 }, ["overwatch"]), name: "Goblin" },
    ],
    tiles: [
      aTile(at(2, 3), { ice: 1 }),
      aTile(at(4, 0), { ice: 1, darkness: 1 }),
      aTile(at(0, 0), { ice: 1 }),
      aTile(at(1, 0), { darkness: 1 }),
      aTile(at(3, 0), { ice: 1 }),
      aTile(at(2, 0), { ice: 1, darkness: 1 }),
    ],
    tileStatuses: [fogAt(at(4, 0)), slipperyAt(at(0, 0)), fogAt(at(1, 0)), slipperyAt(at(3, 0)), slipperyAt(at(2, 0)), fogAt(at(2, 0))],
  }),
  elementalists: aPuzzle({
    heroes: [aTempestarius(at(1, 5), { storm: 8, fire: 2 }), aPyromancer(at(3, 5), { fire: 8, storm: 4 })],
    monsters: [
      { ...aMonster("goblin", at(1, 2), 3, { ice: 1, storm: 1, arrow: 1 }, ["overwatch"]), name: "Goblin" },
      { ...aMonster("imp", at(2, 2), 1, { fire: 1 }, ["fireBurst"]), name: "Imp" },
      { ...aMonster("ogre", at(3, 1), 9, { fire: 4, radiance: 2 }), name: "Ogre" },
    ],
    tiles: [
      aTile(at(1, 0), { earth: 1 }),
      aTile(at(1, 4), { storm: 1 }),
      aTile(at(2, 2), { storm: 1 }),
      aTile(at(3, 3), { fire: 1 }),
      aTile(at(0, 5), { darkness: 1 }),
      aTile(at(4, 5), { ice: 1 }),
    ],
  }),
  fog: aPuzzle({
    heroes: [aRogue(at(2, 4), { darkness: 1 })],
    monsters: [
      { ...aMonster("goblin", at(2, 0), 2, { arrow: 1 }, ["overwatch"]), name: "Goblin" },
      { ...aMonster("rat", at(3, 3), 1, {}, ["evasive"]), name: "Rat" },
    ],
    tiles: [aTile(at(2, 2), { darkness: 1 }), aTile(at(3, 3), { darkness: 2 })],
    tileStatuses: [fogAt(at(2, 2)), fogAt(at(3, 3))],
  }),
  friendlyFire: aPuzzle({
    heroes: [aFighter(at(2, 3), { darkness: 1 }), aPriest(at(2, 2), { shield: 1 }, ["blocking"]), aRogue(at(1, 3))],
    monsters: [{ ...aMonster("ogre", at(3, 3), 3), name: "Ogre" }],
  }),
  lithurge: aPuzzle({
    heroes: [aLithurge(at(2, 5), { earth: 8 }), aFighter(at(3, 2), { earth: 2 })],
    monsters: [
      { ...aMonster("ogre", at(2, 2), 3, { earth: 1, sword: 1 }, ["retaliate"]), name: "Ogre" },
      { ...aMonster("goblin", at(2, 0), 2, { earth: 1 }), name: "Goblin" },
      { ...aMonster("rat", at(4, 5), 1, { earth: 1 }, ["evasive"]), name: "Rat" },
    ],
    tiles: [
      aTile(at(2, 4), { earth: 1 }),
      aTile(at(1, 5), { earth: 2 }),
      aTile(at(2, 1), { darkness: 1 }),
      aTile(at(2, 0), { earth: 1 }),
    ],
    tileStatuses: [wallAt(at(1, 5)), fogAt(at(2, 1))],
  }),
  monsters: aPuzzle({
    heroes: [aFighter(at(2, 3), { sword: 1 })],
    monsters: [
      { ...aMonster("ogre", at(2, 1), 3, { sword: 1 }, ["retaliate"]), name: "Ogre" },
      { ...aMonster("goblin", at(1, 0), 2, { arrow: 2 }, ["overwatch"]), name: "Goblin" },
      { ...aMonster("imp", at(1, 4), 1, { fire: 1 }, ["fireBurst"]), name: "Imp" },
      { ...aMonster("rat", at(3, 2), 2, {}, ["evasive"]), name: "Rat" },
      { ...aMonster("cornered-rat", at(0, 4), 1, {}, ["evasive"]), kind: "rat", name: "Rat" },
    ],
    tiles: [aTile(at(1, 3), { radiance: 1 })],
  }),
  lastBlow: aPuzzle({
    heroes: [aRogue(at(2, 3), { darkness: 1 })],
    monsters: [aMonster("goblin", at(2, 2), 1)],
  }),
  lastImp: aPuzzle({
    heroes: [aRogue(at(2, 3), { darkness: 1 })],
    monsters: [{ ...aMonster("imp", at(2, 2), 1, { fire: 1 }, ["fireBurst"]), name: "Imp" }],
  }),
  priest: aPuzzle({
    heroes: [aPriest(at(2, 3), { radiance: 3 }), { ...aFighter(at(2, 1), { storm: 1, earth: 1 }), usedActionIds: ["windUp"] }],
    monsters: [aMonster("ogre", at(3, 4), 3)],
    tiles: [aTile(at(3, 3), { earth: 1 })],
  }),
  pyromancer: aPuzzle({
    heroes: [aPyromancer(at(2, 4), { fire: 3, storm: 1 })],
    monsters: [
      { ...aMonster("ogre", at(2, 1), 3, { sword: 1 }, ["retaliate"]), name: "Ogre" },
      { ...aMonster("imp", at(3, 1), 1, { fire: 1 }, ["fireBurst"]), name: "Imp" },
    ],
    tiles: [aTile(at(2, 2), { fire: 1 }), aTile(at(0, 4), { ice: 1 })],
  }),
  rogue: aPuzzle({
    heroes: [aRogue(at(1, 3), { darkness: 2, earth: 1 }), aFighter(at(3, 2))],
    monsters: [
      { ...aMonster("goblin", at(1, 0), 2, { arrow: 1 }, ["overwatch"]), name: "Goblin" },
      { ...aMonster("ogre", at(2, 2), 3, { sword: 1 }, ["retaliate"]), name: "Ogre" },
    ],
    tiles: [aTile(at(1, 1), { darkness: 1 }), aTile(at(0, 3), { radiance: 1 })],
  }),
  tempestarius: aPuzzle({
    heroes: [aTempestarius(at(2, 4), { storm: 3, fire: 1 })],
    monsters: [
      { ...aMonster("ogre", at(4, 4), 3, { ice: 1, sword: 1 }, ["retaliate"]), name: "Ogre" },
      { ...aMonster("goblin", at(2, 1), 2, { arrow: 1 }, ["overwatch"]), name: "Goblin" },
    ],
    tiles: [aTile(at(2, 0), { earth: 1 }), aTile(at(0, 4), { darkness: 1 })],
  }),
  teleport: aPuzzle({
    heroes: [aFighter(at(2, 3), { darkness: 1 })],
    monsters: [aMonster("ogre", at(2, 2), 3)],
  }),
};

export const SCENARIO_NAMES = Object.keys(SCENARIOS).toSorted();

export function startingPuzzle(scenario: string | undefined): PuzzleState {
  if (scenario === undefined) {
    return tokenTestPuzzle;
  }
  const puzzle = SCENARIOS[scenario];
  if (!puzzle) {
    throw new Error(`Unknown scenario "${scenario}". Known: ${Object.keys(SCENARIOS).join(", ")}.`);
  }
  return puzzle;
}
