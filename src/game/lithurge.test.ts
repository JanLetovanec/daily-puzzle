import { describe, expect, it } from "vitest";
import { actionAvailability, actionTargets, performAction } from "./actions";
import { findUnit, getHero, getUnit, type PuzzleState } from "./puzzle";
import { tileStatusesAt } from "./statuses";
import {
  aFighter,
  aLithurge,
  aMonster,
  aPuzzle,
  aTile,
  at,
  fogAt,
  slipperyAt,
  statusesOf,
  tileCounts,
  unitCounts,
  wallAt,
} from "./testing/testFactory";

function hpOf(state: PuzzleState, monsterId: string) {
  const monster = state.monsters.find(({ id }) => id === monsterId);
  expect(monster).toBeDefined();
  return monster?.hp;
}

describe("Shape Earth", () => {
  it("puts the Earth paid on a visible free tile, which becomes a Wall", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aLithurge(at(2, 5), { earth: 2 })] });

    // Act
    const next = performAction(state, "lithurge", "shapeEarth", at(2, 3));

    // Assert
    expect(unitCounts(next, "lithurge")).toEqual({ earth: 1 });
    expect(tileCounts(next, at(2, 3))).toEqual({ earth: 1 });
    expect(tileStatusesAt(next, at(2, 3))).toEqual(["wall"]);
  });
});

describe("Wall", () => {
  it("cuts lines of sight", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aLithurge(at(2, 5), { earth: 1 })],
      monsters: [aMonster("ogre", at(2, 1), 3, { earth: 1 })],
      tiles: [aTile(at(2, 3), { earth: 1 })],
      tileStatuses: [wallAt(at(2, 3))],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "lithurge"), "root");

    // Assert
    expect(targets).not.toContainEqual(at(2, 1));
  });

  it("stops movement", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 5))],
      tiles: [aTile(at(2, 4), { earth: 1 })],
      tileStatuses: [wallAt(at(2, 4))],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "fighter"), "move");

    // Assert
    expect(targets).not.toContainEqual(at(2, 4));
    expect(targets).not.toContainEqual(at(2, 3));
  });
});

describe("Root", () => {
  it("roots a visible unit with Earth", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aLithurge(at(2, 5), { earth: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3, { earth: 1 })],
    });

    // Act
    const next = performAction(state, "lithurge", "root", at(2, 2));

    // Assert
    expect(statusesOf(next, "ogre")).toEqual(["rooted"]);
  });
});

describe("Rooted", () => {
  it.each(["move", "charge", "shadowBlade"] as const)("stops a hero from using %s, which would move them", (actionId) => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 4), { earth: 1, darkness: 1 }, ["rooted"])],
      monsters: [aMonster("ogre", at(2, 1), 3), aMonster("goblin", at(1, 4), 2)],
    });

    // Act
    const availability = actionAvailability(state, getHero(state, "fighter"), actionId);

    // Assert
    expect(availability).toBe("rooted");
  });

  it("makes Pound deal 3: 1 from the blocked push, then 2", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { earth: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3, { earth: 1 }, ["rooted"])],
    });

    // Act
    const next = performAction(state, "fighter", "pound", at(2, 2));

    // Assert
    expect(findUnit(next, "ogre")).toBeUndefined();
  });

  it("damages a unit pushed into it, which stays", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 4), { shield: 1 })],
      monsters: [aMonster("ogre", at(2, 3), 3), aMonster("goblin", at(2, 2), 2, { earth: 1 }, ["rooted"])],
    });

    // Act
    const next = performAction(state, "fighter", "shieldBash", at(2, 3));

    // Assert
    expect(getUnit(next, "ogre").position).toEqual(at(2, 3));
    expect(hpOf(next, "ogre")).toBe(2);
    expect(hpOf(next, "goblin")).toBe(2);
  });

  it("harms a hero sliding into it off a Slippery tile", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 5))],
      monsters: [aMonster("goblin", at(2, 2), 2, { earth: 1 }, ["rooted"])],
      tiles: [aTile(at(2, 3), { ice: 1 })],
      tileStatuses: [slipperyAt(at(2, 3))],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(getUnit(next, "fighter").position).toEqual(at(2, 3));
    expect(next.failure).toEqual({ heroId: "fighter", attackerId: "fighter" });
  });

  it("harms a Hasted hero whose extra step runs into it", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 5), { storm: 1 }, ["hasted"])],
      monsters: [aMonster("goblin", at(2, 2), 2, { earth: 1 }, ["rooted"])],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(getUnit(next, "fighter").position).toEqual(at(2, 3));
    expect(next.failure).toEqual({ heroId: "fighter", attackerId: "fighter" });
  });

  it("hurts a Rat each time it tries to flee", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [aMonster("rat", at(2, 2), 1, { earth: 1 }, ["evasive", "rooted"])],
    });

    // Act
    const next = performAction(state, "fighter", "windUp", at(2, 3));

    // Assert
    expect(findUnit(next, "rat")).toBeUndefined();
  });
});

describe("Iron Skin", () => {
  it("gives a hero 1 Earth and a Shield per Earth paid, Rooted and Blocking", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aLithurge(at(2, 5), { earth: 3 }), aFighter(at(2, 3), { sword: 1 })] });

    // Act
    const next = performAction(state, "lithurge", "ironSkin", at(2, 3));

    // Assert
    expect(unitCounts(next, "lithurge")).toEqual({});
    expect(unitCounts(next, "fighter")).toEqual({ earth: 1, shield: 2 });
    expect(statusesOf(next, "fighter")).toEqual(["rooted", "blocking"]);
  });

  it("loses Rooted when the hero's Storm cancels the Earth", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aLithurge(at(2, 5), { earth: 2 }), aFighter(at(2, 3), { storm: 1 })] });

    // Act
    const next = performAction(state, "lithurge", "ironSkin", at(2, 3));

    // Assert
    expect(unitCounts(next, "fighter")).toEqual({ shield: 2 });
    expect(statusesOf(next, "fighter")).toEqual(["blocking"]);
  });
});

describe("Excavate", () => {
  it("puts 1 Earth for each adjacent board edge and Wall", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aLithurge(at(0, 5))],
      tiles: [aTile(at(1, 5), { earth: 1 })],
      tileStatuses: [wallAt(at(1, 5))],
    });

    // Act
    const next = performAction(state, "lithurge", "excavate", at(0, 5));

    // Assert
    expect(tileCounts(next, at(0, 5))).toEqual({ earth: 3 });
  });

  it("has no target in the open, where units don't count", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aLithurge(at(2, 3)), aFighter(at(2, 2))] });

    // Act
    const availability = actionAvailability(state, getHero(state, "lithurge"), "excavate");

    // Assert
    expect(availability).toBe("noTarget");
  });
});

describe("Stomp", () => {
  it("moves 1, puts Earth around and pushes every adjacent unit away at once", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aLithurge(at(2, 4), { earth: 1 }), aFighter(at(1, 3))],
      monsters: [aMonster("ogre", at(2, 2), 3)],
    });

    // Act
    const next = performAction(state, "lithurge", "stomp", at(2, 3));

    // Assert
    expect(getUnit(next, "lithurge").position).toEqual(at(2, 3));
    expect(getUnit(next, "ogre").position).toEqual(at(2, 1));
    expect(getUnit(next, "fighter").position).toEqual(at(0, 3));
    expect(tileCounts(next, at(2, 2))).toEqual({ earth: 1 });
    expect(tileCounts(next, at(1, 3))).toEqual({ earth: 1 });
    expect(tileCounts(next, at(2, 4))).toEqual({ earth: 1 });
  });

  it("damages a unit pushed into a Rooted unit", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aLithurge(at(2, 4), { earth: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3), aMonster("goblin", at(2, 1), 2, { earth: 1 }, ["rooted"])],
    });

    // Act
    const next = performAction(state, "lithurge", "stomp", at(2, 3));

    // Assert
    expect(getUnit(next, "ogre").position).toEqual(at(2, 2));
    expect(hpOf(next, "ogre")).toBe(2);
  });

  it("lets a Rooted Lithurge only stay, crushing Rooted neighbours unharmed", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aLithurge(at(2, 3), { earth: 2 }, ["rooted"])],
      monsters: [aMonster("ogre", at(2, 2), 3, { earth: 1 }, ["rooted"])],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "lithurge"), "stomp");
    const next = performAction(state, "lithurge", "stomp", at(2, 3));

    // Assert
    expect(targets).toEqual([at(2, 3)]);
    expect(unitCounts(next, "lithurge")).toEqual({ earth: 1 });
    expect(next.failure).toBeUndefined();
    expect(hpOf(next, "ogre")).toBe(2);
  });
});

describe("Petrify", () => {
  it("kills a monster with Earth at least its HP, leaving its Earth as a Wall", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aLithurge(at(2, 5), { earth: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 2, { earth: 1 })],
      tiles: [aTile(at(2, 2), { earth: 1 })],
    });

    // Act
    const next = performAction(state, "lithurge", "petrify", at(2, 2));

    // Assert
    expect(findUnit(next, "ogre")).toBeUndefined();
    expect(tileCounts(next, at(2, 2))).toEqual({ earth: 2 });
    expect(tileStatusesAt(next, at(2, 2))).toEqual(["wall"]);
  });

  it("cannot target a monster with less Earth than HP", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aLithurge(at(2, 5), { earth: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3, { earth: 2 })],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "lithurge"), "petrify");

    // Assert
    expect(targets).toEqual([]);
  });

  it("still sets off Fire Burst", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aLithurge(at(2, 5), { earth: 1 })],
      monsters: [aMonster("imp", at(2, 4), 1, { earth: 1, fire: 1 }, ["fireBurst"])],
    });

    // Act
    const next = performAction(state, "lithurge", "petrify", at(2, 4));

    // Assert
    expect(next.failure).toEqual({ heroId: "lithurge", monsterName: "Monster", gimmick: "fireBurst" });
  });
});

describe("Tremor Sense", () => {
  it("needs at least 2 Earth, pays 1 and grants Tremor Sense", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aLithurge(at(2, 5), { earth: 2 })] });

    // Act
    const next = performAction(state, "lithurge", "tremorSense", at(2, 5));

    // Assert
    expect(unitCounts(next, "lithurge")).toEqual({ earth: 1 });
    expect(statusesOf(next, "lithurge")).toEqual(["tremorSense"]);
  });

  it("sees along its row and column through units, Walls and Fog, even Blinded", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aLithurge(at(2, 5), { earth: 1, darkness: 1 }, ["tremorSense", "blinded"])],
      monsters: [aMonster("ogre", at(2, 4), 3), aMonster("goblin", at(2, 0), 2, { earth: 1 })],
      tiles: [aTile(at(2, 2), { earth: 1 }), aTile(at(2, 1), { darkness: 1 })],
      tileStatuses: [wallAt(at(2, 2)), fogAt(at(2, 1))],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "lithurge"), "root");

    // Assert
    expect(targets).toContainEqual(at(2, 0));
  });

  it("lets Absorb take the Earth of Walls in line, so they fall", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aLithurge(at(2, 5), { earth: 1 }, ["tremorSense"])],
      tiles: [aTile(at(2, 2), { earth: 2 })],
      tileStatuses: [wallAt(at(2, 2))],
    });

    // Act
    const next = performAction(state, "lithurge", "absorb", at(2, 5));

    // Assert
    expect(unitCounts(next, "lithurge")).toEqual({ earth: 3 });
    expect(tileStatusesAt(next, at(2, 2))).toEqual([]);
  });
});

describe("One attack per action", () => {
  it("doubles every hit while Holy and pays the Radiance once", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { earth: 1, radiance: 1 }, ["holy"])],
      monsters: [aMonster("ogre", at(2, 2), 9, { earth: 1 }, ["rooted"])],
    });

    // Act
    const next = performAction(state, "fighter", "pound", at(2, 2));

    // Assert
    expect(hpOf(next, "ogre")).toBe(3);
    expect(unitCounts(next, "fighter")).toEqual({});
  });

  it("lets Retaliate strike once, after the action's last hit", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { earth: 1, shield: 2 }, ["blocking"])],
      monsters: [aMonster("ogre", at(2, 2), 9, { earth: 1, sword: 2 }, ["retaliate", "rooted"])],
    });

    // Act
    const next = performAction(state, "fighter", "pound", at(2, 2));

    // Assert
    expect(unitCounts(next, "ogre")).toEqual({ earth: 1, sword: 1 });
    expect(unitCounts(next, "fighter")).toEqual({ shield: 1 });
  });

  it("gives no Retaliate when the last hit kills", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { earth: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3, { earth: 1, sword: 1 }, ["retaliate", "rooted"])],
    });

    // Act
    const next = performAction(state, "fighter", "pound", at(2, 2));

    // Assert
    expect(findUnit(next, "ogre")).toBeUndefined();
    expect(next.failure).toBeUndefined();
  });
});
