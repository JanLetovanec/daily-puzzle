import { describe, expect, it } from "vitest";
import { performAction } from "./actions";
import { attack, damage, harmHero } from "./combat";
import { findUnit, getUnit } from "./puzzle";
import {
  aFighter,
  aMonster,
  aPuzzle,
  aTile,
  anAlly,
  at,
  statusesOf,
  tileCounts,
  unitCounts,
} from "./testing/testFactory";

describe("damage", () => {
  it("lowers the monster's HP", () => {
    // Arrange
    const state = aPuzzle({ monsters: [aMonster("ogre", at(0, 0), 3)] });

    // Act
    const next = damage(state, "ogre", 2);

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 1 });
  });

  it("removes the monster when its HP drops to 0", () => {
    // Arrange
    const state = aPuzzle({ monsters: [aMonster("rat", at(0, 0), 1)] });

    // Act
    const next = damage(state, "rat", 2);

    // Assert
    expect(findUnit(next, "rat")).toBeUndefined();
  });
});

describe("attack", () => {
  it("deals double damage while Holy and costs all your Radiance, ending Holy", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { radiance: 1 }, ["holy"])],
      monsters: [aMonster("ogre", at(2, 2), 3), aMonster("imp", at(3, 3), 3)],
      tiles: [aTile(at(2, 3), { radiance: 1 })],
    });

    // Act
    const next = attack(state, "fighter", ["ogre", "imp"], 1);

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 1 });
    expect(getUnit(next, "imp")).toMatchObject({ hp: 1 });
    expect(unitCounts(next, "fighter")).toEqual({});
    expect(tileCounts(next, at(2, 3))).toEqual({});
    expect(statusesOf(next, "fighter")).toEqual([]);
  });

  it("deals extra damage equal to the Fire the target has, on it and its tile, while Flaming Blade", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { fire: 1 }, ["flamingBlade"])],
      monsters: [aMonster("ogre", at(2, 2), 5, { fire: 2 })],
      tiles: [aTile(at(2, 2), { fire: 1 })],
    });

    // Act
    const next = attack(state, "fighter", ["ogre"], 1);

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 1 });
    expect(statusesOf(next, "fighter")).toEqual(["flamingBlade"]);
  });

  it("doubles the Flaming Blade bonus too while Holy", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { fire: 1, radiance: 1 }, ["holy", "flamingBlade"])],
      monsters: [aMonster("ogre", at(2, 2), 7, { fire: 2 })],
    });

    // Act
    const next = attack(state, "fighter", ["ogre"], 1);

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 1 });
  });

  it("applies through hero actions", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { sword: 1, radiance: 1 }, ["holy"])],
      monsters: [aMonster("ogre", at(2, 2), 3)],
    });

    // Act
    const next = performAction(state, "fighter", "sweep", at(2, 3));

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 1 });
  });
});

describe("harmHero", () => {
  it("fails the puzzle without protection", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { shield: 1 })] });

    // Act
    const { failed } = harmHero(state, "fighter");

    // Assert
    expect(failed).toBe(true);
  });

  it("consumes 1 Shield instead while Blocking", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { shield: 2 }, ["blocking"])] });

    // Act
    const { state: next, failed } = harmHero(state, "fighter");

    // Assert
    expect(failed).toBe(false);
    expect(unitCounts(next, "fighter")).toEqual({ shield: 1 });
    expect(statusesOf(next, "fighter")).toEqual(["blocking"]);
  });

  it("ends Blocking when it consumes the last Shield", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { shield: 1 }, ["blocking"])] });

    // Act
    const { state: next } = harmHero(state, "fighter");

    // Assert
    expect(statusesOf(next, "fighter")).toEqual([]);
  });

  it("consumes the Shield on your tile before your own while Blocking", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [
        aFighter(at(2, 3), { shield: 1 }, ["blockingArea"]),
        anAlly("ally", at(2, 2), { shield: 1 }, ["blocking"]),
      ],
      tiles: [aTile(at(2, 2), { shield: 1 })],
    });

    // Act
    const { state: next } = harmHero(state, "ally");

    // Assert
    expect(tileCounts(next, at(2, 2))).toEqual({});
    expect(unitCounts(next, "ally")).toEqual({ shield: 1 });
  });

  it("protects the Blocking Area hero as Blocking", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { shield: 2 }, ["blockingArea"])] });

    // Act
    const { state: next, failed } = harmHero(state, "fighter");

    // Assert
    expect(failed).toBe(false);
    expect(unitCounts(next, "fighter")).toEqual({ shield: 1 });
  });

  it("lets an adjacent hero consume a Shield from their tile while Blocking Area", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { shield: 1 }, ["blockingArea"]), anAlly("ally", at(2, 2))],
      tiles: [aTile(at(2, 2), { shield: 2 })],
    });

    // Act
    const { state: next, failed } = harmHero(state, "ally");

    // Assert
    expect(failed).toBe(false);
    expect(tileCounts(next, at(2, 2))).toEqual({ shield: 1 });
    expect(unitCounts(next, "fighter")).toEqual({ shield: 1 });
  });

  it("does not cover a diagonal hero with Blocking Area", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { shield: 1 }, ["blockingArea"]), anAlly("ally", at(3, 2))],
      tiles: [aTile(at(3, 2), { shield: 1 })],
    });

    // Act
    const { failed } = harmHero(state, "ally");

    // Assert
    expect(failed).toBe(true);
  });

  it("does not let an adjacent hero without a Shield on their tile escape", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { shield: 1 }, ["blockingArea"]), anAlly("ally", at(2, 2), { shield: 1 })],
    });

    // Act
    const { failed } = harmHero(state, "ally");

    // Assert
    expect(failed).toBe(true);
  });
});
