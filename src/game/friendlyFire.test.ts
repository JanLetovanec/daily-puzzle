import { describe, expect, it } from "vitest";
import { actionTargets, performAction, slaysAlly } from "./actions";
import { getHero } from "./puzzle";
import {
  aFighter,
  aMonster,
  aPriest,
  aPuzzle,
  aRogue,
  at,
  statusesOf,
  unitCounts,
} from "./testing/testFactory";

describe("Attacking an ally", () => {
  it("costs a Blocking ally 1 Shield, so Shadow Blade can carry the Fighter past them", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { darkness: 1 }), aPriest(at(2, 2), { shield: 1 }, ["blocking"])],
    });

    // Act
    const next = performAction(state, "fighter", "shadowBlade", at(2, 2));

    // Assert
    expect(next.failure).toBeUndefined();
    expect(getHero(next, "fighter").position).toEqual(at(2, 1));
    expect(unitCounts(next, "priest")).toEqual({});
  });

  it("slays an unprotected ally, failing the puzzle", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { darkness: 1 }), aPriest(at(2, 2))] });

    // Act
    const next = performAction(state, "fighter", "shadowBlade", at(2, 2));

    // Assert
    expect(next.failure).toEqual({ heroId: "priest", attackerId: "fighter" });
  });

  it("lets Charge target an ally in line", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 4)), aPriest(at(2, 1))] });

    // Act
    const targets = actionTargets(state, getHero(state, "fighter"), "charge");

    // Assert
    expect(targets).toEqual([at(2, 1)]);
  });

  it("lets Shield Bash push an ally without harming them", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { shield: 1 }), aPriest(at(2, 2))] });

    // Act
    const next = performAction(state, "fighter", "shieldBash", at(2, 2));

    // Assert
    expect(next.failure).toBeUndefined();
    expect(getHero(next, "priest").position).toEqual(at(2, 1));
  });

  it("leaves allies out of Sweep", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { sword: 1 }), aPriest(at(2, 2))],
      monsters: [aMonster("ogre", at(3, 3), 3)],
    });

    // Act
    const next = performAction(state, "fighter", "sweep", at(2, 3));

    // Assert
    expect(next.failure).toBeUndefined();
  });
});

describe("slaysAlly", () => {
  it("is true only for a target whose hit would slay an ally", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { darkness: 1 }), aPriest(at(1, 3)), aRogue(at(3, 3), { shield: 1 }, ["blocking"])],
      monsters: [aMonster("ogre", at(2, 2), 3)],
    });

    // Act
    const slays = [at(1, 3), at(3, 3), at(2, 2)].map((target) => slaysAlly(state, "fighter", "shadowBlade", target));

    // Assert
    expect(slays).toEqual([true, false, false]);
  });
});

describe("Blind on a hero", () => {
  it("does not target yourself", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aRogue(at(0, 0), { darkness: 1 })] });

    // Act
    const targets = actionTargets(state, getHero(state, "rogue"), "blind");

    // Assert
    expect(targets).toEqual([]);
  });

  it("blinds an ally", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aRogue(at(0, 0), { darkness: 1 }), aFighter(at(0, 3))] });

    // Act
    const next = performAction(state, "rogue", "blind", at(0, 3));

    // Assert
    expect(unitCounts(next, "fighter")).toEqual({ darkness: 1 });
    expect(statusesOf(next, "fighter")).toEqual(["blinded"]);
  });

  it("leaves a Blinded hero only the actions that need no sight", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { darkness: 1 }, ["blinded"])],
      monsters: [aMonster("ogre", at(2, 2), 3)],
    });
    const fighter = getHero(state, "fighter");

    // Act
    const pound = actionTargets(state, fighter, "pound");
    const move = actionTargets(state, fighter, "move");

    // Assert
    expect(pound).toEqual([]);
    expect(move).not.toEqual([]);
  });
});
