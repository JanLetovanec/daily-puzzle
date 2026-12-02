import { describe, expect, it } from "vitest";
import { actionTargets, performAction } from "./actions";
import { attack } from "./combat";
import { findUnit, getHero, getUnit } from "./puzzle";
import {
  aFighter,
  aMonster,
  aPuzzle,
  aRogue,
  aTile,
  at,
  statusesOf,
  tileCounts,
  unitCounts,
} from "./testing/testFactory";

describe("Skulk", () => {
  it("targets free adjacent tiles", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aRogue(at(0, 0))], monsters: [aMonster("ogre", at(1, 0), 3)] });

    // Act
    const targets = actionTargets(state, getHero(state, "rogue"), "skulk");

    // Assert
    expect(targets).toEqual([at(0, 1)]);
  });

  it("stays used when you have no Darkness after the step", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aRogue(at(2, 2))] });

    // Act
    const next = performAction(state, "rogue", "skulk", at(2, 1));

    // Assert
    expect(getHero(next, "rogue")).toMatchObject({ position: at(2, 1), usedActionIds: ["skulk"] });
  });

  it("pays 1 Darkness, from the tile it steps onto first, and refreshes itself", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aRogue(at(2, 2), { darkness: 1 })],
      tiles: [aTile(at(2, 1), { darkness: 1 })],
    });

    // Act
    const next = performAction(state, "rogue", "skulk", at(2, 1));

    // Assert
    expect(getHero(next, "rogue").usedActionIds).toEqual([]);
    expect(tileCounts(next, at(2, 1))).toEqual({});
    expect(unitCounts(next, "rogue")).toEqual({ darkness: 1 });
  });
});

describe("Sneak", () => {
  it("targets visible free tiles with Darkness", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aRogue(at(0, 0), { darkness: 1 })],
      monsters: [aMonster("ogre", at(0, 2), 3)],
      tiles: [aTile(at(3, 0), { darkness: 1 }), aTile(at(0, 3), { darkness: 1 }), aTile(at(1, 1), { darkness: 1 })],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "rogue"), "sneak");

    // Assert
    expect(targets).toEqual([at(3, 0)]);
  });

  it("pays 1 Darkness and teleports to the tile", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aRogue(at(0, 0), { darkness: 1 })],
      tiles: [aTile(at(0, 4), { darkness: 1 })],
    });

    // Act
    const next = performAction(state, "rogue", "sneak", at(0, 4));

    // Assert
    expect(getHero(next, "rogue").position).toEqual(at(0, 4));
    expect(unitCounts(next, "rogue")).toEqual({});
    expect(tileCounts(next, at(0, 4))).toEqual({ darkness: 1 });
  });
});

describe("Dust Bomb", () => {
  it("pays 1 Earth to put 1 Darkness on a visible tile, even under a monster", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aRogue(at(2, 4), { earth: 1 })],
      monsters: [aMonster("ogre", at(2, 1), 3)],
    });

    // Act
    const next = performAction(state, "rogue", "dustBomb", at(2, 1));

    // Assert
    expect(unitCounts(next, "rogue")).toEqual({});
    expect(tileCounts(next, at(2, 1))).toEqual({ darkness: 1 });
    expect(unitCounts(next, "ogre")).toEqual({});
  });
});

describe("Blind", () => {
  it("gives a visible monster all your Darkness and Blinded status", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aRogue(at(2, 4), { darkness: 1 })],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1 }, ["overwatch"])],
      tiles: [aTile(at(2, 4), { darkness: 1 })],
    });

    // Act
    const next = performAction(state, "rogue", "blind", at(2, 0));

    // Assert
    expect(unitCounts(next, "rogue")).toEqual({});
    expect(tileCounts(next, at(2, 4))).toEqual({});
    expect(unitCounts(next, "goblin")).toEqual({ arrow: 1, darkness: 2 });
    expect(statusesOf(next, "goblin")).toEqual(["overwatch", "blinded"]);
  });

  it("leaves the monster unblinded when its Radiance cancels all the Darkness", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aRogue(at(2, 4), { darkness: 1 })],
      monsters: [aMonster("goblin", at(2, 0), 2, { radiance: 2 })],
    });

    // Act
    const next = performAction(state, "rogue", "blind", at(2, 0));

    // Assert
    expect(unitCounts(next, "goblin")).toEqual({ radiance: 1 });
    expect(statusesOf(next, "goblin")).toEqual([]);
  });
});

describe("Blinded", () => {
  it("stops Overwatch", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(1, 3), { radiance: 1 })],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1, darkness: 1 }, ["overwatch", "blinded"])],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(next.failure).toBeUndefined();
    expect(unitCounts(next, "goblin")).toEqual({ arrow: 1, darkness: 1 });
  });

  it("stops Retaliate", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [aMonster("ogre", at(2, 2), 3, { sword: 1, darkness: 1 }, ["retaliate", "blinded"])],
    });

    // Act
    const next = attack(state, "fighter", ["ogre"], 1);

    // Assert
    expect(next.failure).toBeUndefined();
    expect(unitCounts(next, "ogre")).toEqual({ sword: 1, darkness: 1 });
  });

  it("does not stop Fire Burst", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [aMonster("imp", at(2, 2), 1, { fire: 1, darkness: 1 }, ["fireBurst", "blinded"])],
    });

    // Act
    const next = attack(state, "fighter", ["imp"], 1);

    // Assert
    expect(next.failure).toMatchObject({ gimmick: "fireBurst" });
  });

  it("does not stop Evasive", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 4))],
      monsters: [aMonster("rat", at(2, 2), 1, { darkness: 1 }, ["evasive", "blinded"])],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(getUnit(next, "rat").position).toEqual(at(2, 1));
  });
});

describe("Backstab", () => {
  it("pays all your Darkness and deals that much damage to an adjacent monster", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aRogue(at(2, 3), { darkness: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3)],
      tiles: [aTile(at(2, 3), { darkness: 1 })],
    });

    // Act
    const next = performAction(state, "rogue", "backstab", at(2, 2));

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 1 });
    expect(unitCounts(next, "rogue")).toEqual({});
    expect(tileCounts(next, at(2, 3))).toEqual({});
  });
});

describe("Flank", () => {
  const flankState = () =>
    aPuzzle({
      heroes: [aRogue(at(2, 3)), aFighter(at(2, 1))],
      monsters: [aMonster("ogre", at(2, 2), 3), aMonster("rat", at(1, 3), 1)],
    });

  it("targets an adjacent monster only with a hero directly beyond it", () => {
    // Arrange
    const state = flankState();

    // Act
    const targets = actionTargets(state, getHero(state, "rogue"), "flank");

    // Assert
    expect(targets).toEqual([at(2, 2)]);
  });

  it("deals 3 damage", () => {
    // Arrange
    const state = flankState();

    // Act
    const next = performAction(state, "rogue", "flank", at(2, 2));

    // Assert
    expect(findUnit(next, "ogre")).toBeUndefined();
  });
});
