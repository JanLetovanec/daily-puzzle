import { describe, expect, it } from "vitest";
import { actionAvailability, actionTargets, performAction } from "./actions";
import { attack } from "./combat";
import { getHero, getUnit } from "./puzzle";
import { isWon } from "./solver/moves";
import { tileStatusesAt } from "./statuses";
import {
  aCryophant,
  aFighter,
  aMonster,
  aPuzzle,
  aTile,
  anAlly,
  at,
  fogAt,
  slipperyAt,
  statusesOf,
  tileCounts,
  unitCounts,
} from "./testing/testFactory";

describe("Scrying", () => {
  it("needs at least 2 Ice, pays 1 and grants Scrying", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aCryophant(at(2, 5), { ice: 2 })] });

    // Act
    const next = performAction(state, "cryophant", "scrying", at(2, 5));

    // Assert
    expect(unitCounts(next, "cryophant")).toEqual({ ice: 1 });
    expect(statusesOf(next, "cryophant")).toEqual(["scrying"]);
  });

  it("is unavailable with only 1 Ice", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aCryophant(at(2, 5), { ice: 1 })] });

    // Act
    const availability = actionAvailability(state, getHero(state, "cryophant"), "scrying");

    // Assert
    expect(availability).toBe("noTarget");
  });

  it("sees an Ice tile out of line and inside Fog", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aCryophant(at(0, 5), { ice: 1 }, ["scrying"])],
      tiles: [aTile(at(4, 0), { ice: 1, darkness: 1 })],
      tileStatuses: [fogAt(at(4, 0))],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "cryophant"), "chill");

    // Assert
    expect(targets).toContainEqual(at(4, 0));
  });

  it("is overridden by Blinded", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aCryophant(at(0, 5), { ice: 1, darkness: 1 }, ["scrying", "blinded"])],
      tiles: [aTile(at(4, 0), { ice: 1 })],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "cryophant"), "chill");

    // Assert
    expect(targets).toEqual([]);
  });
});

describe("Frost Walk", () => {
  it("puts Ice on your starting tile and on each tile you enter", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aCryophant(at(2, 5))] });

    // Act
    const next = performAction(state, "cryophant", "frostWalk", at(2, 3));

    // Assert
    expect(getUnit(next, "cryophant").position).toEqual(at(2, 3));
    expect([at(2, 5), at(2, 4), at(2, 3)].map((position) => tileCounts(next, position))).toEqual([
      { ice: 1 },
      { ice: 1 },
      { ice: 1 },
    ]);
  });
});

describe("Chill", () => {
  it("puts 1 Ice on a bare tile", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aCryophant(at(2, 5))] });

    // Act
    const next = performAction(state, "cryophant", "chill", at(2, 3));

    // Assert
    expect(tileCounts(next, at(2, 3))).toEqual({ ice: 1 });
    expect(unitCounts(next, "cryophant")).toEqual({});
  });

  it("puts 2 Ice on a tile that already has Ice, and you gain 1", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aCryophant(at(2, 5))], tiles: [aTile(at(2, 3), { ice: 1 })] });

    // Act
    const next = performAction(state, "cryophant", "chill", at(2, 3));

    // Assert
    expect(tileCounts(next, at(2, 3))).toEqual({ ice: 3 });
    expect(unitCounts(next, "cryophant")).toEqual({ ice: 1 });
  });

  it("puts 2 Ice on a tile whose unit has Ice, and you gain 1", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aCryophant(at(2, 5))],
      monsters: [aMonster("ogre", at(2, 3), 3, { ice: 1 })],
    });

    // Act
    const next = performAction(state, "cryophant", "chill", at(2, 3));

    // Assert
    expect(tileCounts(next, at(2, 3))).toEqual({ ice: 2 });
    expect(unitCounts(next, "cryophant")).toEqual({ ice: 1 });
  });
});

describe("Flash Freeze", () => {
  it("freezes a monster with 3 Ice across it and its tile, which wins once every monster is Frozen", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aCryophant(at(2, 5), { ice: 2 })],
      monsters: [aMonster("ogre", at(2, 2), 3, { ice: 2 })],
      tiles: [aTile(at(2, 2), { ice: 1 })],
    });

    // Act
    const next = performAction(state, "cryophant", "flashFreeze", at(2, 2));

    // Assert
    expect(statusesOf(next, "ogre")).toEqual(["frozen"]);
    expect(isWon(next)).toBe(true);
  });

  it("can freeze yourself with exactly 3 Ice, staying Frozen on the 1 left", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aCryophant(at(2, 5), { ice: 3 })] });

    // Act
    const next = performAction(state, "cryophant", "flashFreeze", at(2, 5));

    // Assert
    expect(unitCounts(next, "cryophant")).toEqual({ ice: 1 });
    expect(statusesOf(next, "cryophant")).toEqual(["frozen"]);
  });
});

describe("Frozen", () => {
  it("makes a monster immune to damage", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [aMonster("ogre", at(2, 2), 3, { ice: 1 }, ["frozen"])],
    });

    // Act
    const next = attack(state, "fighter", ["ogre"], 5);

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 3 });
  });

  it("stops a hero from acting", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aCryophant(at(2, 5), { ice: 1 }, ["frozen"])] });

    // Act
    const availability = actionAvailability(state, getHero(state, "cryophant"), "chill");

    // Assert
    expect(availability).toBe("frozen");
  });

  it("stops a Goblin's Overwatch", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(1, 3), { radiance: 1 })],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1, ice: 1 }, ["overwatch", "frozen"])],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(next.failure).toBeUndefined();
    expect(unitCounts(next, "goblin")).toEqual({ arrow: 1, ice: 1 });
  });

  it("lets Overwatch spend an Arrow on a Frozen hero without harming them", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 2)), anAlly("ally", at(2, 4), { ice: 1, radiance: 1 }, ["frozen"])],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1 }, ["overwatch"])],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(1, 2));

    // Assert
    expect(next.failure).toBeUndefined();
    expect(unitCounts(next, "goblin")).toEqual({});
  });
});

describe("Freeze Ground", () => {
  it("makes the target and each tile connected to it through Ice Slippery", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aCryophant(at(0, 5), { earth: 1, ice: 1 })],
      tiles: [aTile(at(0, 3), { ice: 1 }), aTile(at(1, 3), { ice: 1 }), aTile(at(3, 3), { ice: 1 })],
    });

    // Act
    const next = performAction(state, "cryophant", "freezeGround", at(0, 3));

    // Assert
    expect([at(0, 3), at(1, 3), at(3, 3)].map((position) => tileStatusesAt(next, position))).toEqual([
      ["slippery"],
      ["slippery"],
      [],
    ]);
  });
});

describe("Slippery", () => {
  it("slides a moving unit 1 extra tile for free, then the move carries on", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 5))],
      tiles: [aTile(at(2, 4), { ice: 1 })],
      tileStatuses: [slipperyAt(at(2, 4))],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(getUnit(next, "fighter").position).toEqual(at(2, 2));
  });

  it("does not slide a pushed unit", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aCryophant(at(2, 5), { ice: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3)],
      tiles: [aTile(at(2, 3), { ice: 1 }), aTile(at(2, 1), { ice: 1 })],
      tileStatuses: [slipperyAt(at(2, 1))],
    });

    // Act
    const next = performAction(state, "cryophant", "waterStream", at(2, 3), at(2, 2));

    // Assert
    expect(getUnit(next, "ogre").position).toEqual(at(2, 1));
  });
});

describe("Water Stream", () => {
  it("pushes a unit next to the source straight away from it by the Ice paid, even out of sight", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aCryophant(at(2, 5), { ice: 2 })],
      monsters: [aMonster("ogre", at(1, 3), 3)],
      tiles: [aTile(at(2, 3), { ice: 1 })],
    });

    // Act
    const next = performAction(state, "cryophant", "waterStream", at(2, 3), at(1, 3));

    // Assert
    expect(unitCounts(next, "cryophant")).toEqual({});
    expect(getUnit(next, "ogre").position).toEqual(at(0, 3));
  });
});

describe("Embrittle", () => {
  it("makes a monster with Ice Brittle, so each hit deals 1 more", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aCryophant(at(2, 5), { ice: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3, { ice: 1 })],
    });

    // Act
    const brittle = performAction(state, "cryophant", "embrittle", at(2, 2));
    const next = attack(brittle, "cryophant", ["ogre"], 1);

    // Assert
    expect(statusesOf(brittle, "ogre")).toEqual(["brittle"]);
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 1 });
  });
});
