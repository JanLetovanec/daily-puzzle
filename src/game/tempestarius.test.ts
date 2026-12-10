import { describe, expect, it } from "vitest";
import { actionChoices, actionTargets, performAction } from "./actions";
import { findUnit, getHero, getUnit } from "./puzzle";
import {
  aFighter,
  aMonster,
  aPuzzle,
  aTempestarius,
  aTile,
  anAlly,
  at,
  statusesOf,
  tileCounts,
  unitCounts,
} from "./testing/testFactory";

describe("Tailwind", () => {
  it("gives the Storm paid to a visible hero, who gains Hasted", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aTempestarius(at(0, 4), { storm: 1 }), anAlly("ally", at(0, 1))] });

    // Act
    const next = performAction(state, "tempestarius", "tailwind", at(0, 1));

    // Assert
    expect(unitCounts(next, "tempestarius")).toEqual({});
    expect(unitCounts(next, "ally")).toEqual({ storm: 1 });
    expect(statusesOf(next, "ally")).toEqual(["hasted"]);
  });

  it("can target yourself, taking the Storm from your tile onto you", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aTempestarius(at(2, 4))], tiles: [aTile(at(2, 4), { storm: 1 })] });

    // Act
    const next = performAction(state, "tempestarius", "tailwind", at(2, 4));

    // Assert
    expect(tileCounts(next, at(2, 4))).toEqual({});
    expect(unitCounts(next, "tempestarius")).toEqual({ storm: 1 });
    expect(statusesOf(next, "tempestarius")).toEqual(["hasted"]);
  });
});

describe("Closed Circuit", () => {
  it("targets Earth in a straight line past units, but not past walls", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aTempestarius(at(2, 4))],
      monsters: [aMonster("ogre", at(2, 3), 3)],
      tiles: [aTile(at(2, 1), { earth: 1 }), aTile(at(4, 4), { earth: 1 })],
      walls: [at(3, 4)],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "tempestarius"), "closedCircuit");

    // Assert
    expect(targets).toEqual([at(2, 1)]);
  });

  it("offers second tiles in the other directions only, stopping at walls", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aTempestarius(at(2, 4))],
      tiles: [aTile(at(2, 2), { earth: 1 })],
      walls: [at(0, 4)],
    });

    // Act
    const choices = actionChoices(state, "tempestarius", "closedCircuit", at(2, 2));

    // Assert
    expect(choices).toEqual([at(3, 4), at(4, 4), at(2, 5), at(1, 4)]);
  });

  it("puts Storm on your tile and between you and both targets, but not on the targets", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aTempestarius(at(2, 4))], tiles: [aTile(at(2, 1), { earth: 1 })] });

    // Act
    const next = performAction(state, "tempestarius", "closedCircuit", at(2, 1), at(4, 4));

    // Assert
    expect([at(2, 4), at(2, 3), at(2, 2), at(3, 4)].map((position) => tileCounts(next, position))).toEqual([
      { storm: 1 },
      { storm: 1 },
      { storm: 1 },
      { storm: 1 },
    ]);
    expect(tileCounts(next, at(2, 1))).toEqual({ earth: 1 });
    expect(tileCounts(next, at(4, 4))).toEqual({});
  });
});

describe("Strong Wind", () => {
  it("offers the free tiles next to the target", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aTempestarius(at(2, 5), { storm: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3)],
      walls: [at(1, 2)],
    });

    // Act
    const choices = actionChoices(state, "tempestarius", "strongWind", at(2, 2));

    // Assert
    expect(choices).toEqual([at(2, 1), at(3, 2), at(2, 3)]);
  });

  it("pays 1 Storm to push the target 1 tile onto the picked tile, even towards you", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aTempestarius(at(2, 5), { storm: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3)],
    });

    // Act
    const next = performAction(state, "tempestarius", "strongWind", at(2, 2), at(2, 3));

    // Assert
    expect(getUnit(next, "ogre").position).toEqual(at(2, 3));
    expect(unitCounts(next, "tempestarius")).toEqual({});
  });
});

describe("Electrocute", () => {
  it("targets a visible monster with Ice and Storm, counting its tile", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aTempestarius(at(2, 5), { storm: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3, { ice: 1 }), aMonster("imp", at(4, 5), 1, { ice: 1 })],
      tiles: [aTile(at(2, 2), { storm: 1 })],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "tempestarius"), "electrocute");

    // Assert
    expect(targets).toEqual([at(2, 2)]);
  });

  it("strips Swords and Arrows from the target and each monster connected through Storm, electrocuting them", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aTempestarius(at(0, 5), { storm: 1 })],
      monsters: [
        aMonster("ogre", at(0, 2), 3, { ice: 1, storm: 1, sword: 2 }, ["retaliate"]),
        aMonster("goblin", at(2, 2), 2, { arrow: 2 }, ["overwatch"]),
        aMonster("imp", at(4, 2), 1),
      ],
      tiles: [aTile(at(1, 2), { storm: 1 }), aTile(at(2, 2), { storm: 1 })],
    });

    // Act
    const next = performAction(state, "tempestarius", "electrocute", at(0, 2));

    // Assert
    expect(unitCounts(next, "ogre")).toEqual({ ice: 1, storm: 1 });
    expect(statusesOf(next, "ogre")).toEqual(["electrocuted"]);
    expect(unitCounts(next, "goblin")).toEqual({});
    expect(statusesOf(next, "goblin")).toEqual(["electrocuted"]);
    expect(statusesOf(next, "imp")).toEqual([]);
  });
});

describe("Electrocuted", () => {
  it("shares damage with every other Electrocuted monster, without spreading again", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 0), { sword: 1 })],
      monsters: [
        aMonster("ogre", at(1, 1), 3, { storm: 1 }, ["electrocuted"]),
        aMonster("goblin", at(4, 5), 3, { storm: 1 }, ["electrocuted"]),
        aMonster("imp", at(4, 0), 3, { storm: 1 }, ["electrocuted"]),
      ],
    });

    // Act
    const next = performAction(state, "fighter", "sweep", at(0, 0));

    // Assert
    expect(["ogre", "goblin", "imp"].map((id) => getUnit(next, id))).toMatchObject([{ hp: 2 }, { hp: 2 }, { hp: 2 }]);
  });

  it("lets a monster killed by shared damage burst", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 0), { sword: 1 })],
      monsters: [
        aMonster("ogre", at(1, 1), 3, { storm: 1 }, ["electrocuted"]),
        aMonster("imp", at(4, 4), 1, { storm: 1, fire: 1 }, ["fireBurst", "electrocuted"]),
        aMonster("goblin", at(4, 3), 4),
      ],
    });

    // Act
    const next = performAction(state, "fighter", "sweep", at(0, 0));

    // Assert
    expect(findUnit(next, "imp")).toBeUndefined();
    expect(getUnit(next, "goblin")).toMatchObject({ hp: 1 });
  });
});

describe("Teleport", () => {
  it("targets free tiles connected to your tile through Storm, unseen ones included", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aTempestarius(at(0, 5))],
      monsters: [aMonster("ogre", at(1, 5), 3)],
      tiles: [aTile(at(1, 5), { storm: 1 }), aTile(at(2, 5), { storm: 1 }), aTile(at(2, 4), { storm: 1 })],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "tempestarius"), "teleport");

    // Assert
    expect(targets).toEqual([at(2, 5), at(2, 4)]);
  });
});

describe("Storm Cloud", () => {
  it("puts Ice and Storm on a visible tile whose unit has Darkness", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aTempestarius(at(2, 5), { storm: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3, { darkness: 1 })],
    });

    // Act
    const next = performAction(state, "tempestarius", "stormCloud", at(2, 2));

    // Assert
    expect(tileCounts(next, at(2, 2))).toEqual({ ice: 1, storm: 1 });
    expect(unitCounts(next, "tempestarius")).toEqual({});
  });
});

describe("Overcharge", () => {
  it("drains the hero's Storm, damages monsters on the 8 surrounding tiles and rings them with Storm", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aTempestarius(at(2, 5), { storm: 1, fire: 1 }), anAlly("ally", at(2, 2), { storm: 3 })],
      monsters: [aMonster("ogre", at(3, 3), 3), aMonster("goblin", at(2, 1), 2)],
    });

    // Act
    const next = performAction(state, "tempestarius", "overcharge", at(2, 2));

    // Assert
    expect(unitCounts(next, "tempestarius")).toEqual({});
    expect(unitCounts(next, "ally")).toEqual({});
    expect(["ogre", "goblin"].map((id) => getUnit(next, id))).toMatchObject([{ hp: 2 }, { hp: 1 }]);
    expect([at(1, 1), at(3, 3), at(2, 3)].map((position) => tileCounts(next, position))).toEqual([
      { storm: 1 },
      { storm: 1 },
      { storm: 1 },
    ]);
  });

  it("offers no refresh when no monster would die", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [
        aTempestarius(at(2, 5), { storm: 1, fire: 1 }),
        { ...anAlly("ally", at(2, 2), { storm: 3 }), usedActionIds: ["windUp"] },
      ],
      monsters: [aMonster("ogre", at(3, 3), 3)],
    });

    // Act
    const choices = actionChoices(state, "tempestarius", "overcharge", at(2, 2));

    // Assert
    expect(choices).toBeUndefined();
  });

  it("refreshes the picked used action of the hero when a monster dies", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [
        aTempestarius(at(2, 5), { storm: 1, fire: 1 }),
        { ...anAlly("ally", at(2, 2), { storm: 3 }), usedActionIds: ["windUp"] },
      ],
      monsters: [aMonster("imp", at(3, 3), 1)],
    });

    // Act
    const choices = actionChoices(state, "tempestarius", "overcharge", at(2, 2));
    const next = performAction(state, "tempestarius", "overcharge", at(2, 2), "windUp");

    // Assert
    expect(choices).toEqual(["windUp"]);
    expect(getHero(next, "ally").usedActionIds).toEqual([]);
  });

  it("can refresh itself when you overcharge yourself", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aTempestarius(at(2, 2), { storm: 4, fire: 1 })],
      monsters: [aMonster("imp", at(3, 3), 1)],
    });

    // Act
    const next = performAction(state, "tempestarius", "overcharge", at(2, 2), "overcharge");

    // Assert
    expect(getHero(next, "tempestarius").usedActionIds).toEqual([]);
  });
});
