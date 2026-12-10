import { describe, expect, it } from "vitest";
import { actionChoices, actionTargets, performAction } from "./actions";
import { findUnit, getHero, getUnit } from "./puzzle";
import {
  aMonster,
  aPuzzle,
  aPyromancer,
  aTile,
  anAlly,
  at,
  fogAt,
  statusesOf,
  tileCounts,
  unitCounts,
} from "./testing/testFactory";

describe("Elemental Walk", () => {
  it("takes the Elements from each tile it enters and leaves other tokens", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPyromancer(at(2, 4))],
      tiles: [aTile(at(2, 3), { fire: 1, radiance: 1 }), aTile(at(2, 2), { earth: 1 })],
    });

    // Act
    const next = performAction(state, "pyromancer", "elementalWalk", at(2, 2));

    // Assert
    expect(unitCounts(next, "pyromancer")).toEqual({ fire: 1, earth: 1 });
    expect(tileCounts(next, at(2, 3))).toEqual({ radiance: 1 });
  });
});

describe("Absorb", () => {
  it("takes the Elements from every visible tile, but not from units or tiles out of sight", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPyromancer(at(2, 4))],
      monsters: [aMonster("ogre", at(2, 1), 3, { fire: 1 })],
      tiles: [aTile(at(2, 2), { storm: 1 }), aTile(at(0, 4), { ice: 1 }), aTile(at(2, 0), { earth: 1 })],
    });

    // Act
    const next = performAction(state, "pyromancer", "absorb", at(2, 4));

    // Assert
    expect(unitCounts(next, "pyromancer")).toEqual({ storm: 1, ice: 1 });
    expect(unitCounts(next, "ogre")).toEqual({ fire: 1 });
    expect(tileCounts(next, at(2, 0))).toEqual({ earth: 1 });
  });
});

describe("Magic Missile", () => {
  it("offers only the Elements you hold", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPyromancer(at(2, 4), { fire: 1, storm: 1, radiance: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3)],
    });

    // Act
    const choices = actionChoices(state, "pyromancer", "magicMissile", at(2, 2));

    // Assert
    expect(choices).toEqual(["fire", "storm"]);
  });

  it("pays the picked Element and gives it to the target", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPyromancer(at(2, 4), { fire: 1, storm: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3)],
    });

    // Act
    const next = performAction(state, "pyromancer", "magicMissile", at(2, 2), "storm");

    // Assert
    expect(unitCounts(next, "pyromancer")).toEqual({ fire: 1 });
    expect(unitCounts(next, "ogre")).toEqual({ storm: 1 });
  });
});

describe("Kindle", () => {
  it("puts Fire on each visible tile in the picked direction", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aPyromancer(at(2, 5))], monsters: [aMonster("ogre", at(2, 2), 3)] });

    // Act
    const next = performAction(state, "pyromancer", "kindle", at(2, 4));

    // Assert
    expect([at(2, 4), at(2, 3), at(2, 2)].map((position) => tileCounts(next, position))).toEqual([
      { fire: 1 },
      { fire: 1 },
      { fire: 1 },
    ]);
    expect(tileCounts(next, at(2, 1))).toEqual({});
    expect(tileCounts(next, at(1, 5))).toEqual({});
  });
});

describe("Spread Fire", () => {
  it("pays 1 Fire to put Fire on each tile next to the chosen one", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aPyromancer(at(2, 5), { fire: 1 })], tiles: [aTile(at(2, 2), { fire: 1 })] });

    // Act
    const next = performAction(state, "pyromancer", "spreadFire", at(2, 2));

    // Assert
    expect(unitCounts(next, "pyromancer")).toEqual({});
    expect([at(1, 2), at(3, 2), at(2, 1), at(2, 3)].map((position) => tileCounts(next, position))).toEqual([
      { fire: 1 },
      { fire: 1 },
      { fire: 1 },
      { fire: 1 },
    ]);
  });
});

describe("Scorch", () => {
  it("deals 2 damage, then consumes all Fire the target has", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPyromancer(at(2, 4), { fire: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3, { fire: 2 })],
      tiles: [aTile(at(2, 2), { fire: 1 })],
    });

    // Act
    const next = performAction(state, "pyromancer", "scorch", at(2, 2));

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 1 });
    expect(unitCounts(next, "ogre")).toEqual({});
    expect(tileCounts(next, at(2, 2))).toEqual({});
  });

  it("sets off the Fire Burst of an Imp it kills", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPyromancer(at(2, 4), { fire: 1 })],
      monsters: [aMonster("imp", at(2, 2), 1, { fire: 3 }, ["fireBurst"]), aMonster("ogre", at(1, 2), 3)],
    });

    // Act
    const next = performAction(state, "pyromancer", "scorch", at(2, 2));

    // Assert
    expect(findUnit(next, "ogre")).toBeUndefined();
  });
});

describe("Searing Flame", () => {
  it("turns all the target's Radiance into Darkness on it, blinds it and deals 1 damage", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPyromancer(at(2, 4))],
      monsters: [aMonster("ogre", at(2, 2), 3, { fire: 1, radiance: 1 })],
      tiles: [aTile(at(2, 2), { radiance: 1 })],
    });

    // Act
    const next = performAction(state, "pyromancer", "searingFlame", at(2, 2));

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 2 });
    expect(unitCounts(next, "ogre")).toEqual({ fire: 1, darkness: 2 });
    expect(tileCounts(next, at(2, 2))).toEqual({});
    expect(statusesOf(next, "ogre")).toContain("blinded");
  });

  it("blinds before the hit, so an adjacent Ogre cannot Retaliate", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPyromancer(at(2, 3))],
      monsters: [aMonster("ogre", at(2, 2), 3, { fire: 1, radiance: 1, sword: 1 }, ["retaliate"])],
    });

    // Act
    const next = performAction(state, "pyromancer", "searingFlame", at(2, 2));

    // Assert
    expect(next.failure).toBeUndefined();
  });
});

describe("Steam", () => {
  it("turns the tile's Ice into Darkness and covers it in Fog", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aPyromancer(at(2, 4), { fire: 1 })], tiles: [aTile(at(2, 2), { ice: 2 })] });

    // Act
    const next = performAction(state, "pyromancer", "steam", at(2, 2));

    // Assert
    expect(tileCounts(next, at(2, 2))).toEqual({ darkness: 2 });
    expect(next.tileStatuses).toEqual([fogAt(at(2, 2))]);
  });
});

describe("Fan the Flames", () => {
  it("doubles the Fire on the tile and on the unit on it", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPyromancer(at(2, 4), { storm: 1 })],
      monsters: [aMonster("ogre", at(2, 2), 3, { fire: 2 })],
      tiles: [aTile(at(2, 2), { fire: 1 })],
    });

    // Act
    const next = performAction(state, "pyromancer", "fanTheFlames", at(2, 2));

    // Assert
    expect(unitCounts(next, "ogre")).toEqual({ fire: 4 });
    expect(tileCounts(next, at(2, 2))).toEqual({ fire: 2 });
  });
});

describe("Blast Off", () => {
  it("lands up to N tiles away from an adjacent unit or the board edge, stopping early at an obstacle", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPyromancer(at(0, 3), { fire: 2 })],
      monsters: [aMonster("ogre", at(0, 4), 3), aMonster("imp", at(0, 1))],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "pyromancer"), "blastOff");

    // Assert
    expect(targets).toHaveLength(2);
    expect(targets).toEqual(expect.arrayContaining([at(0, 2), at(2, 3)]));
  });

  it("is a Move, so Hasted adds 1 tile", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aPyromancer(at(2, 5), { fire: 1, storm: 1 }, ["hasted"])] });

    // Act
    const next = performAction(state, "pyromancer", "blastOff", at(2, 4));

    // Assert
    expect(getHero(next, "pyromancer").position).toEqual(at(2, 3));
    expect(unitCounts(next, "pyromancer")).toEqual({ storm: 1 });
  });
});

describe("Fireball", () => {
  it("deals 1 damage to each monster on and around the tile, even out of sight, and spares heroes", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPyromancer(at(2, 5), { fire: 3 }), anAlly("ally", at(3, 2))],
      monsters: [aMonster("ogre", at(2, 2), 3), aMonster("imp", at(2, 1))],
    });

    // Act
    const next = performAction(state, "pyromancer", "fireball", at(2, 2));

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 2 });
    expect(findUnit(next, "imp")).toBeUndefined();
    expect(next.failure).toBeUndefined();
  });
});
