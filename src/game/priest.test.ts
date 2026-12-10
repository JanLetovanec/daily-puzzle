import { describe, expect, it } from "vitest";
import { actionChoices, actionTargets, performAction, tryPerformAction } from "./actions";
import { findUnit, getHero, getUnit } from "./puzzle";
import { tileStatusesAt } from "./statuses";
import {
  aMonster,
  aPriest,
  aPuzzle,
  aTile,
  anAlly,
  at,
  statusesOf,
  tileCounts,
  unitCounts,
} from "./testing/testFactory";

describe("Pray", () => {
  it("gains 2 Radiance", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aPriest(at(2, 2))] });

    // Act
    const next = performAction(state, "priest", "pray", at(2, 2));

    // Assert
    expect(unitCounts(next, "priest")).toEqual({ radiance: 2 });
  });
});

describe("Bless", () => {
  it("targets your own tile and tiles in line up to the first unit or wall", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aPriest(at(0, 0)), anAlly("ally", at(2, 0))], walls: [at(0, 2)] });

    // Act
    const targets = actionTargets(state, getHero(state, "priest"), "bless");

    // Assert
    expect(targets).toEqual([at(0, 0), at(1, 0), at(2, 0), at(0, 1)]);
  });

  it("puts Radiance on the tile and each adjacent tile, giving it to units standing there", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aPriest(at(2, 2)), anAlly("ally", at(3, 2))] });

    // Act
    const next = performAction(state, "priest", "bless", at(2, 2));

    // Assert
    expect(unitCounts(next, "priest")).toEqual({ radiance: 1 });
    expect(unitCounts(next, "ally")).toEqual({ radiance: 1 });
    expect(tileCounts(next, at(3, 2))).toEqual({});
    expect(tileCounts(next, at(2, 1))).toEqual({ radiance: 1 });
  });
});

describe("Haste", () => {
  const hasteState = () =>
    aPuzzle({
      heroes: [aPriest(at(0, 0), { radiance: 1 }), { ...anAlly("ally", at(2, 0), { storm: 1 }), usedActionIds: ["windUp"] }],
    });

  it("targets a visible hero with Storm and a used action, offering their used actions", () => {
    // Arrange
    const state = hasteState();

    // Act
    const targets = actionTargets(state, getHero(state, "priest"), "haste");
    const choices = actionChoices(state, "priest", "haste", at(2, 0));

    // Assert
    expect(targets).toEqual([at(2, 0)]);
    expect(choices).toEqual(["windUp"]);
  });

  it("refreshes the picked action and makes them Hasted", () => {
    // Arrange
    const state = hasteState();

    // Act
    const next = performAction(state, "priest", "haste", at(2, 0), "windUp");

    // Assert
    expect(getHero(next, "ally").usedActionIds).toEqual([]);
    expect(statusesOf(next, "ally")).toEqual(["hasted"]);
    expect(unitCounts(next, "priest")).toEqual({});
  });

  it("is refused, not thrown, when its target tile holds no hero", () => {
    // Arrange
    const state = hasteState();

    // Act
    const next = tryPerformAction(state, "priest", "haste", at(3, 0), "windUp");

    // Assert
    expect(next).toBeUndefined();
  });

  it("cannot be used without picking an action", () => {
    // Arrange
    const state = hasteState();

    // Act
    const use = () => performAction(state, "priest", "haste", at(2, 0));

    // Assert
    expect(use).toThrow("cannot use haste");
  });
});

describe("Hasted", () => {
  it("moves 1 extra tile after a Move", () => {
    // Arrange
    const state = aPuzzle({ heroes: [anAlly("ally", at(0, 0), { storm: 1 }, ["hasted"])] });

    // Act
    const next = performAction(state, "ally", "move", at(0, 2));

    // Assert
    expect(getUnit(next, "ally").position).toEqual(at(0, 3));
  });

  it("stops the extra tile at an obstacle", () => {
    // Arrange
    const state = aPuzzle({ heroes: [anAlly("ally", at(0, 0), { storm: 1 }, ["hasted"])], walls: [at(0, 3)] });

    // Act
    const next = performAction(state, "ally", "move", at(0, 2));

    // Assert
    expect(getUnit(next, "ally").position).toEqual(at(0, 2));
  });

  it("does not extend a teleport", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [anAlly("ally", at(0, 0), { storm: 1, darkness: 1 }, ["hasted"])],
      monsters: [aMonster("ogre", at(0, 1), 3)],
    });

    // Act
    const next = performAction(state, "ally", "shadowBlade", at(0, 1));

    // Assert
    expect(getUnit(next, "ally").position).toEqual(at(0, 2));
  });
});

describe("Ward", () => {
  it("gives Blocking to a visible hero with Shields, yourself included", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aPriest(at(0, 0), { radiance: 1, shield: 1 }), anAlly("ally", at(0, 3))] });

    // Act
    const targets = actionTargets(state, getHero(state, "priest"), "ward");
    const next = performAction(state, "priest", "ward", at(0, 0));

    // Assert
    expect(targets).toEqual([at(0, 0)]);
    expect(statusesOf(next, "priest")).toEqual(["blocking"]);
  });
});

describe("Holy Fire", () => {
  it("puts Radiance on each tile connected through Fire", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPriest(at(0, 0))],
      tiles: [aTile(at(1, 0), { fire: 1 }), aTile(at(1, 1), { fire: 2 }), aTile(at(3, 1), { fire: 1 })],
    });

    // Act
    const next = performAction(state, "priest", "holyFire", at(1, 0));

    // Assert
    expect(tileCounts(next, at(1, 0))).toEqual({ fire: 1, radiance: 1 });
    expect(tileCounts(next, at(1, 1))).toEqual({ fire: 2, radiance: 1 });
    expect(tileCounts(next, at(3, 1))).toEqual({ fire: 1 });
  });
});

describe("Blessed Water", () => {
  it("consumes the tile's Radiance and removes the statuses of the tile and its unit", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPriest(at(0, 0)), anAlly("ally", at(0, 2), { shield: 1 }, ["blocking"])],
      tiles: [aTile(at(0, 2), { ice: 1, radiance: 2 })],
      tileStatuses: [{ position: at(0, 2), status: "hallowed" }],
    });

    // Act
    const next = performAction(state, "priest", "blessedWater", at(0, 2));

    // Assert
    expect(tileCounts(next, at(0, 2))).toEqual({ ice: 1 });
    expect(statusesOf(next, "ally")).toEqual([]);
    expect(tileStatusesAt(next, at(0, 2))).toEqual([]);
  });

  it("removes a monster's gimmick", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPriest(at(0, 0))],
      monsters: [aMonster("goblin", at(0, 2), 2, { arrow: 1 }, ["overwatch"])],
      tiles: [aTile(at(0, 2), { ice: 1, radiance: 1 })],
    });

    // Act
    const next = performAction(state, "priest", "blessedWater", at(0, 2));

    // Assert
    expect(statusesOf(next, "goblin")).toEqual([]);
  });
});

describe("Hallowed Ground", () => {
  it("targets visible empty tiles with Earth", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPriest(at(0, 0), { radiance: 1 })],
      monsters: [aMonster("rat", at(0, 2))],
      tiles: [aTile(at(1, 0), { earth: 1 }), aTile(at(0, 2), { earth: 1 }), aTile(at(1, 1), { earth: 1 })],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "priest"), "hallowedGround");

    // Assert
    expect(targets).toEqual([at(1, 0)]);
  });

  it("puts 3 Radiance on the tile and makes it Hallowed", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aPriest(at(0, 0), { radiance: 1 })], tiles: [aTile(at(1, 0), { earth: 1 })] });

    // Act
    const next = performAction(state, "priest", "hallowedGround", at(1, 0));

    // Assert
    expect(tileCounts(next, at(1, 0))).toEqual({ earth: 1, radiance: 3 });
    expect(tileStatusesAt(next, at(1, 0))).toEqual(["hallowed"]);
  });

  it("damages a monster entering it by the Radiance on the tile", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [anAlly("ally", at(0, 0), { earth: 1 })],
      monsters: [aMonster("ogre", at(1, 0), 3)],
      tiles: [aTile(at(2, 0), { radiance: 2 })],
      tileStatuses: [{ position: at(2, 0), status: "hallowed" }],
    });

    // Act
    const next = performAction(state, "ally", "pound", at(1, 0));

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ position: at(2, 0), hp: 1 });
  });

  it("stops a push when the monster dies on it", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [anAlly("ally", at(0, 0), { shield: 2 })],
      monsters: [aMonster("rat", at(1, 0))],
      tiles: [aTile(at(2, 0), { radiance: 1 })],
      tileStatuses: [{ position: at(2, 0), status: "hallowed" }],
    });

    // Act
    const next = performAction(state, "ally", "shieldBash", at(1, 0));

    // Assert
    expect(findUnit(next, "rat")).toBeUndefined();
  });

  it("ends when the tile has no Radiance", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [anAlly("ally", at(0, 0), { darkness: 1 })],
      tiles: [aTile(at(0, 1), { radiance: 1 })],
      tileStatuses: [{ position: at(0, 1), status: "hallowed" }],
    });

    // Act
    const next = performAction(state, "ally", "move", at(0, 1));

    // Assert
    expect(tileStatusesAt(next, at(0, 1))).toEqual([]);
  });
});
