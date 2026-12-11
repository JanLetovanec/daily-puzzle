import { describe, expect, it } from "vitest";
import { actionAvailability, performAction } from "./actions";
import { attack } from "./combat";
import { findUnit, getHero, getUnit } from "./puzzle";
import { aFighter, aMonster, aPriest, aPuzzle, aTile, anAlly, at, statusesOf, unitCounts } from "./testing/testFactory";

describe("Retaliate", () => {
  it("pays 1 Sword to strike back at an adjacent attacker it survives", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [aMonster("ogre", at(2, 2), 3, { sword: 1 }, ["retaliate"])],
    });

    // Act
    const next = attack(state, "fighter", ["ogre"], 1);

    // Assert
    expect(unitCounts(next, "ogre")).toEqual({});
    expect(statusesOf(next, "ogre")).toEqual([]);
    expect(next.failure).toEqual({ heroId: "fighter", monsterName: "Monster", gimmick: "retaliate" });
  });

  it("is stopped by Blocking", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { shield: 1 }, ["blocking"])],
      monsters: [aMonster("ogre", at(2, 2), 3, { sword: 1 }, ["retaliate"])],
    });

    // Act
    const next = attack(state, "fighter", ["ogre"], 1);

    // Assert
    expect(unitCounts(next, "fighter")).toEqual({});
    expect(next.failure).toBeUndefined();
  });

  it("ignores an attacker on a diagonal", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(1, 3))],
      monsters: [aMonster("ogre", at(2, 2), 3, { sword: 1 }, ["retaliate"])],
    });

    // Act
    const next = attack(state, "fighter", ["ogre"], 1);

    // Assert
    expect(unitCounts(next, "ogre")).toEqual({ sword: 1 });
    expect(next.failure).toBeUndefined();
  });

  it("cannot strike back once killed", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [aMonster("ogre", at(2, 2), 1, { sword: 1 }, ["retaliate"])],
    });

    // Act
    const next = attack(state, "fighter", ["ogre"], 1);

    // Assert
    expect(next.failure).toBeUndefined();
  });
});

describe("Overwatch", () => {
  it("pays 1 Arrow to shoot a hero carrying Radiance who enters a visible tile", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(1, 3), { radiance: 1 })],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1 }, ["overwatch"])],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(unitCounts(next, "goblin")).toEqual({});
    expect(next.failure).toEqual({ heroId: "fighter", monsterName: "Monster", gimmick: "overwatch" });
  });

  it("shoots a hero entering a visible tile with Radiance", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(1, 3))],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1 }, ["overwatch"])],
      tiles: [aTile(at(2, 3), { radiance: 1 })],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(next.failure).toMatchObject({ gimmick: "overwatch" });
  });

  it("ignores a hero without Radiance", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(1, 3))],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1 }, ["overwatch"])],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(next.failure).toBeUndefined();
  });

  it("cannot see past a unit", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(1, 3), { radiance: 1 })],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1 }, ["overwatch"]), aMonster("rat", at(2, 1))],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(next.failure).toBeUndefined();
  });

  it("sees the board after alchemy, so Darkness on the tile cancels the hero's Radiance first", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(1, 3), { radiance: 1 })],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1 }, ["overwatch"])],
      tiles: [aTile(at(2, 3), { darkness: 1 })],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(next.failure).toBeUndefined();
  });

  it("shoots a hero left in view when the unit blocking its sight steps away", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 2)), anAlly("ally", at(2, 4), { radiance: 1 })],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1 }, ["overwatch"])],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(1, 2));

    // Assert
    expect(next.failure).toEqual({ heroId: "ally", monsterName: "Monster", gimmick: "overwatch" });
  });

  it("does not shoot a hero it already had in view before the action", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(1, 3)), anAlly("ally", at(2, 4), { radiance: 1 })],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1 }, ["overwatch"])],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(0, 3));

    // Assert
    expect(next.failure).toBeUndefined();
  });

  it("shoots a hero in view the moment it gains Radiance", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3)), aPriest(at(2, 4))],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1 }, ["overwatch"])],
    });

    // Act
    const next = performAction(state, "priest", "bless", at(2, 3));

    // Assert
    expect(next.failure).toMatchObject({ heroId: "fighter", gimmick: "overwatch" });
  });
});

describe("Fire Burst", () => {
  it("deals 3 damage to each adjacent monster when it dies", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 5))],
      monsters: [aMonster("imp", at(2, 2), 1, { fire: 1 }, ["fireBurst"]), aMonster("ogre", at(3, 2), 3)],
    });

    // Act
    const next = attack(state, "fighter", ["imp"], 1);

    // Assert
    expect(findUnit(next, "ogre")).toBeUndefined();
  });

  it("fails the puzzle when it hits an unprotected hero", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [aMonster("imp", at(2, 2), 1, { fire: 1 }, ["fireBurst"])],
    });

    // Act
    const next = attack(state, "fighter", ["imp"], 1);

    // Assert
    expect(next.failure).toEqual({ heroId: "fighter", monsterName: "Monster", gimmick: "fireBurst" });
  });

  it("sets off the Fire Burst of an imp it kills", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 5))],
      monsters: [
        aMonster("first", at(1, 2), 1, { fire: 1 }, ["fireBurst"]),
        aMonster("second", at(2, 2), 1, { fire: 1 }, ["fireBurst"]),
        aMonster("ogre", at(3, 2), 3),
      ],
    });

    // Act
    const next = attack(state, "fighter", ["first"], 1);

    // Assert
    expect(next.monsters).toEqual([]);
  });

  it("does nothing once the status has ended", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 5))],
      monsters: [aMonster("imp", at(2, 2), 1), aMonster("ogre", at(3, 2), 3)],
    });

    // Act
    const next = attack(state, "fighter", ["imp"], 1);

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 3 });
  });
});

describe("Evasive", () => {
  it("steps directly away from the hero who ends an action next to it", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 4))],
      monsters: [aMonster("rat", at(2, 2), 1, {}, ["evasive"])],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(getUnit(next, "rat").position).toEqual(at(2, 1));
  });

  it("stays put instead of stepping sideways when the tile behind it is blocked", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 2))],
      monsters: [aMonster("rat", at(2, 0), 1, {}, ["evasive"])],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 1));

    // Assert
    expect(getUnit(next, "rat").position).toEqual(at(2, 0));
  });

  it("ignores an adjacent hero who did not act", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 5)), anAlly("ally", at(3, 2))],
      monsters: [aMonster("rat", at(2, 2), 1, {}, ["evasive"])],
    });

    // Act
    const next = performAction(state, "fighter", "windUp", at(0, 5));

    // Assert
    expect(getUnit(next, "rat").position).toEqual(at(2, 2));
  });

  it("takes a Charge's hit before it can flee", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 5))],
      monsters: [aMonster("rat", at(2, 2), 2, {}, ["evasive"])],
    });

    // Act
    const next = performAction(state, "fighter", "charge", at(2, 2));

    // Assert
    expect(getUnit(next, "rat")).toMatchObject({ hp: 1, position: at(2, 1) });
  });
});

describe("failure", () => {
  it("makes every action unavailable", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      failure: { heroId: "fighter", monsterName: "Goblin", gimmick: "overwatch" },
    });

    // Act
    const availability = actionAvailability(state, getHero(state, "fighter"), "windUp");

    // Assert
    expect(availability).toBe("failed");
  });
});
