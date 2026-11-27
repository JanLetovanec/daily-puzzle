import { describe, expect, it } from "vitest";
import { actionAvailability, actionTargets, isActionAvailable, performAction, performActionSteps } from "./actions";
import { findUnit, getHero, getUnit } from "./puzzle";
import {
  aFighter,
  aMonster,
  aPriest,
  aPuzzle,
  aTile,
  anAlly,
  at,
  fighterIn,
  statusesOf,
  tileCounts,
  unitCounts,
} from "./testing/testFactory";

describe("Wind Up", () => {
  it("gains 2 Swords and is used up", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3))] });

    // Act
    const next = performAction(state, "fighter", "windUp", at(2, 3));

    // Assert
    expect(unitCounts(next, "fighter")).toEqual({ sword: 2 });
    expect(isActionAvailable(next, fighterIn(next), "windUp")).toBe(false);
  });

  it("cancels Shields on the tile", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3))], tiles: [aTile(at(2, 3), { shield: 1 })] });

    // Act
    const next = performAction(state, "fighter", "windUp", at(2, 3));

    // Assert
    expect(tileCounts(next, at(2, 3))).toEqual({});
    expect(unitCounts(next, "fighter")).toEqual({ sword: 1 });
  });
});

describe("Elemental Blade", () => {
  it("gains Swords equal to the most numerous Element you have, without consuming it", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { fire: 1, earth: 2 })],
      tiles: [aTile(at(2, 3), { fire: 2 })],
    });

    // Act
    const next = performAction(state, "fighter", "elementalBlade", at(2, 3));

    // Assert
    expect(unitCounts(next, "fighter")).toEqual({ fire: 1, earth: 2, sword: 3 });
    expect(tileCounts(next, at(2, 3))).toEqual({ fire: 2 });
  });
});

describe("Move", () => {
  it("targets free tiles up to 2 away in straight lines, stopping at units", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(0, 0))], monsters: [aMonster("goblin", at(1, 0))] });

    // Act
    const targets = actionTargets(state, fighterIn(state), "move");

    // Assert
    expect(targets).toEqual([at(0, 1), at(0, 2)]);
  });

  it("stops at walls", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(0, 0))], walls: [at(1, 0), at(0, 2)] });

    // Act
    const targets = actionTargets(state, fighterIn(state), "move");

    // Assert
    expect(targets).toEqual([at(0, 1)]);
  });

  it("resolves alchemy on each tile stepped on", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { fire: 1 })],
      tiles: [aTile(at(2, 2), { ice: 1 }), aTile(at(2, 1), { ice: 1 })],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 1));

    // Assert
    expect(getUnit(next, "fighter").position).toEqual(at(2, 1));
    expect(unitCounts(next, "fighter")).toEqual({});
    expect(tileCounts(next, at(2, 2))).toEqual({});
    expect(tileCounts(next, at(2, 1))).toEqual({ ice: 1 });
  });
});

describe("Priest's Move", () => {
  it("targets free tiles up to 2 away diagonally, stopping at units and walls", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPriest(at(2, 2))],
      monsters: [aMonster("goblin", at(3, 1))],
      walls: [at(1, 3)],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "priest"), "diagonalMove");

    // Assert
    expect(targets).toEqual([at(3, 3), at(4, 4), at(1, 1), at(0, 0)]);
  });

  it("moves step by step along the diagonal", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPriest(at(2, 2), { fire: 1 })],
      tiles: [aTile(at(3, 3), { ice: 1 })],
    });

    // Act
    const next = performAction(state, "priest", "diagonalMove", at(4, 4));

    // Assert
    expect(getUnit(next, "priest").position).toEqual(at(4, 4));
    expect(tileCounts(next, at(3, 3))).toEqual({});
  });
});

describe("availability", () => {
  it("tells apart an action whose cost cannot be paid", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3))], monsters: [aMonster("goblin", at(2, 2))] });

    // Act
    const availability = actionAvailability(state, fighterIn(state), "sweep");

    // Assert
    expect(availability).toBe("cannotPay");
  });

  it("tells apart an action without a valid target", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { sword: 1 })] });

    // Act
    const availability = actionAvailability(state, fighterIn(state), "sweep");

    // Assert
    expect(availability).toBe("noTarget");
  });

  it("tells apart a used action, even when it also cannot be paid", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { sword: 1 })], monsters: [aMonster("goblin", at(2, 2), 3)] });
    const swept = performAction(state, "fighter", "sweep", at(2, 3));

    // Act
    const availability = actionAvailability(swept, fighterIn(swept), "sweep");

    // Assert
    expect(availability).toBe("used");
  });

  it("checks a target requirement before paying the cost", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { fire: 2 })] });

    // Act
    const available = isActionAvailable(state, fighterIn(state), "flamingSlash");

    // Assert
    expect(available).toBe(true);
  });
});

describe("Charge", () => {
  it("targets the first unit in line when it is a monster at least 2 tiles away", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [aMonster("goblin", at(2, 1)), aMonster("imp", at(1, 3)), aMonster("hidden", at(2, 0))],
    });

    // Act
    const targets = actionTargets(state, fighterIn(state), "charge");

    // Assert
    expect(targets).toEqual([at(2, 1)]);
  });

  it("cannot see a monster behind a wall", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [aMonster("goblin", at(2, 0))],
      walls: [at(2, 1)],
    });

    // Act
    const targets = actionTargets(state, fighterIn(state), "charge");

    // Assert
    expect(targets).toEqual([]);
  });

  it("moves next to the monster, damages it for 1, then pushes it 1", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 4), { fire: 1 })],
      monsters: [aMonster("goblin", at(2, 1), 2)],
      tiles: [aTile(at(2, 3), { ice: 1 })],
    });

    // Act
    const next = performAction(state, "fighter", "charge", at(2, 1));

    // Assert
    expect(getUnit(next, "fighter").position).toEqual(at(2, 2));
    expect(unitCounts(next, "fighter")).toEqual({});
    expect(getUnit(next, "goblin")).toMatchObject({ hp: 1, position: at(2, 0) });
  });
});

describe("Sweep", () => {
  it("damages every monster on the 8 surrounding tiles for 1", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { sword: 1 })],
      monsters: [aMonster("imp", at(1, 2), 2), aMonster("rat", at(3, 4), 1), aMonster("far", at(2, 1), 2)],
    });

    // Act
    const next = performAction(state, "fighter", "sweep", at(2, 3));

    // Assert
    expect(getUnit(next, "imp")).toMatchObject({ hp: 1 });
    expect(findUnit(next, "rat")).toBeUndefined();
    expect(getUnit(next, "far")).toMatchObject({ hp: 2 });
    expect(unitCounts(next, "fighter")).toEqual({});
  });
});

describe("Shield Bash", () => {
  it("pushes the monster by the number of Shields paid", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 0), { shield: 1 })],
      monsters: [aMonster("goblin", at(1, 0))],
      tiles: [aTile(at(0, 0), { shield: 1 })],
    });

    // Act
    const next = performAction(state, "fighter", "shieldBash", at(1, 0));

    // Assert
    expect(getUnit(next, "goblin").position).toEqual(at(3, 0));
    expect(unitCounts(next, "fighter")).toEqual({});
  });
});

describe("Pound", () => {
  it("pushes the monster 1 when the way is free", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { earth: 1 })], monsters: [aMonster("ogre", at(2, 4), 3)] });

    // Act
    const next = performAction(state, "fighter", "pound", at(2, 4));

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 3, position: at(2, 5) });
  });

  it("damages the monster for 2 instead when the push is blocked", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 4), { earth: 1 })], monsters: [aMonster("ogre", at(2, 5), 3)] });

    // Act
    const next = performAction(state, "fighter", "pound", at(2, 5));

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 1, position: at(2, 5) });
  });
});

describe("Sliding Shove", () => {
  it("keeps pushing while the unit lands on Ice", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 0), { ice: 1 })],
      monsters: [aMonster("goblin", at(1, 0))],
      tiles: [aTile(at(2, 0), { ice: 1 }), aTile(at(3, 0), { ice: 1 })],
    });

    // Act
    const next = performAction(state, "fighter", "slidingShove", at(1, 0));

    // Assert
    expect(getUnit(next, "goblin").position).toEqual(at(4, 0));
  });

  it("stops sliding when alchemy melts the Ice it lands on", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 0), { ice: 1 })],
      monsters: [aMonster("goblin", at(1, 0), 1, { fire: 1 })],
      tiles: [aTile(at(2, 0), { ice: 1 }), aTile(at(3, 0), { ice: 1 })],
    });

    // Act
    const next = performAction(state, "fighter", "slidingShove", at(1, 0));

    // Assert
    expect(getUnit(next, "goblin").position).toEqual(at(2, 0));
  });

  it("can shove a hero", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(0, 0), { ice: 1 }), anAlly("ally", at(1, 0))] });

    // Act
    const next = performAction(state, "fighter", "slidingShove", at(1, 0));

    // Assert
    expect(getUnit(next, "ally").position).toEqual(at(2, 0));
  });
});

describe("Shadow Blade", () => {
  it("only targets monsters with a free tile behind them", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { darkness: 1 })],
      monsters: [aMonster("imp", at(1, 3)), aMonster("ogre", at(2, 4)), aMonster("rat", at(2, 5))],
    });

    // Act
    const targets = actionTargets(state, fighterIn(state), "shadowBlade");

    // Assert
    expect(targets).toEqual([at(1, 3)]);
  });

  it("damages the monster for 1, then teleports behind it", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { darkness: 1 })],
      monsters: [aMonster("imp", at(1, 3), 2)],
    });

    // Act
    const next = performAction(state, "fighter", "shadowBlade", at(1, 3));

    // Assert
    expect(getUnit(next, "imp")).toMatchObject({ hp: 1 });
    expect(getUnit(next, "fighter").position).toEqual(at(0, 3));
  });
});

describe("Zap", () => {
  it("damages each monster on tiles connected through Storm, visible or not", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 0), { storm: 1 })],
      monsters: [aMonster("blocker", at(1, 0), 2), aMonster("hidden", at(3, 0), 2), aMonster("apart", at(1, 2), 2)],
      tiles: [aTile(at(1, 0), { storm: 1 }), aTile(at(2, 0), { storm: 1 }), aTile(at(3, 0), { storm: 1 })],
    });

    // Act
    const next = performAction(state, "fighter", "zap", at(1, 0));

    // Assert
    expect(getUnit(next, "blocker")).toMatchObject({ hp: 1 });
    expect(getUnit(next, "hidden")).toMatchObject({ hp: 1 });
    expect(getUnit(next, "apart")).toMatchObject({ hp: 2 });
  });
});

describe("Guard", () => {
  it("gains Blocking", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { shield: 1 })] });

    // Act
    const next = performAction(state, "fighter", "guard", at(2, 3));

    // Assert
    expect(statusesOf(next, "fighter")).toEqual(["blocking"]);
  });

  it("loses Blocking once its Shields are cancelled", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { shield: 1 }, ["blocking"])] });

    // Act
    const next = performAction(state, "fighter", "windUp", at(2, 3));

    // Assert
    expect(statusesOf(next, "fighter")).toEqual([]);
  });
});

describe("Stand Ground", () => {
  it("puts 1 Shield on each adjacent tile and gains Blocking Area", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { shield: 1 })] });

    // Act
    const next = performAction(state, "fighter", "standGround", at(2, 3));

    // Assert
    expect(statusesOf(next, "fighter")).toEqual(["blockingArea"]);
    for (const adjacent of [at(2, 2), at(3, 3), at(2, 4), at(1, 3)]) {
      expect(tileCounts(next, adjacent)).toEqual({ shield: 1 });
    }
    expect(tileCounts(next, at(3, 2))).toEqual({});
  });

  it("puts no Shield on an adjacent wall", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { shield: 1 })], walls: [at(2, 2)] });

    // Act
    const next = performAction(state, "fighter", "standGround", at(2, 3));

    // Assert
    expect(tileCounts(next, at(2, 2))).toEqual({});
  });

  it("loses Blocking Area when moving off its tile", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { shield: 1 }, ["blockingArea"])] });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 2));

    // Assert
    expect(statusesOf(next, "fighter")).toEqual([]);
  });

  it("loses Blocking Area when pushed off its tile", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(1, 0), { shield: 1 }, ["blockingArea"]), anAlly("ally", at(0, 0), { ice: 1 })],
    });

    // Act
    const next = performAction(state, "ally", "slidingShove", at(1, 0));

    // Assert
    expect(statusesOf(next, "fighter")).toEqual([]);
  });
});

describe("Smite", () => {
  it("pays 1 Sword and gains Holy", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { sword: 1, radiance: 1 })] });

    // Act
    const next = performAction(state, "fighter", "smite", at(2, 3));

    // Assert
    expect(statusesOf(next, "fighter")).toEqual(["holy"]);
    expect(unitCounts(next, "fighter")).toEqual({ radiance: 1 });
  });
});

describe("Flaming Slash", () => {
  it("pays 1 Fire and gains Flaming Blade", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { fire: 2 })] });

    // Act
    const next = performAction(state, "fighter", "flamingSlash", at(2, 3));

    // Assert
    expect(statusesOf(next, "fighter")).toEqual(["flamingBlade"]);
    expect(unitCounts(next, "fighter")).toEqual({ fire: 1 });
  });

  it("loses Flaming Blade once its Fire is cancelled mid-move", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { fire: 1 }, ["flamingBlade"])],
      tiles: [aTile(at(2, 2), { ice: 1 })],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 1));

    // Assert
    expect(statusesOf(next, "fighter")).toEqual([]);
  });
});

describe("Action steps", () => {
  it("records each tile entered, the hit and the push of a Charge, in order", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 4), { fire: 1 })],
      monsters: [aMonster("goblin", at(2, 1), 2)],
      tiles: [aTile(at(2, 3), { ice: 1 })],
    });

    // Act
    const steps = performActionSteps(state, "fighter", "charge", at(2, 1));

    // Assert
    expect(steps.map(({ cause }) => cause)).toEqual([
      { kind: "walk", unitId: "fighter" },
      { kind: "walk", unitId: "fighter" },
      { kind: "attack" },
      { kind: "push", unitId: "goblin" },
    ]);
    expect(steps.map(({ state: step }) => getUnit(step, "fighter").position)).toEqual([
      at(2, 3),
      at(2, 2),
      at(2, 2),
      at(2, 2),
    ]);
    expect(unitCounts(steps[0].state, "fighter")).toEqual({});
    expect(steps.map(({ state: step }) => getUnit(step, "goblin"))).toMatchObject([
      { hp: 2, position: at(2, 1) },
      { hp: 2, position: at(2, 1) },
      { hp: 1, position: at(2, 1) },
      { hp: 1, position: at(2, 0) },
    ]);
  });

  it("records a blocked push with its direction before the hit it causes", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 4), { earth: 1 })], monsters: [aMonster("ogre", at(2, 5), 3)] });

    // Act
    const steps = performActionSteps(state, "fighter", "pound", at(2, 5));

    // Assert
    expect(steps.map(({ cause }) => cause)).toEqual([
      { kind: "pay" },
      { kind: "blocked", unitId: "ogre", direction: at(0, 1) },
      { kind: "attack" },
    ]);
  });

  it("records where a teleport started", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { darkness: 1 })], monsters: [aMonster("ogre", at(2, 2), 3)] });

    // Act
    const steps = performActionSteps(state, "fighter", "shadowBlade", at(2, 2));

    // Assert
    const arrival = steps[steps.length - 1];
    expect(arrival.cause).toEqual({ kind: "teleport", unitId: "fighter", from: at(2, 3) });
    expect(getUnit(arrival.state, "fighter").position).toEqual(at(2, 1));
  });

  it("ends with the same state performAction returns", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3))] });

    // Act
    const steps = performActionSteps(state, "fighter", "windUp", at(2, 3));

    // Assert
    expect(steps).toEqual([{ state: performAction(state, "fighter", "windUp", at(2, 3)), cause: { kind: "effect" } }]);
  });
});
