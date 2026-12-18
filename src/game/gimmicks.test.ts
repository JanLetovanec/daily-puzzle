import { describe, expect, it } from "vitest";
import { actionAvailability, actionTargets, performAction } from "./actions";
import { attack } from "./combat";
import { push } from "./movement";
import { findUnit, getHero, getUnit } from "./puzzle";
import { tileStatusesAt } from "./statuses";
import {
  aFighter,
  aLithurge,
  aMonster,
  aPriest,
  aPuzzle,
  aTile,
  anAlly,
  at,
  oozeAt,
  statusesOf,
  tileCounts,
  unitCounts,
} from "./testing/testFactory";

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

describe("Nocturnal", () => {
  it("hides a Bat with Darkness and its tile from a hero's eyes", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPriest(at(2, 4))],
      monsters: [aMonster("bat", at(2, 2), 1, { darkness: 1 }, ["nocturnal"])],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "priest"), "bless");

    // Assert
    expect(targets).not.toContainEqual(at(2, 2));
  });

  it("is seen through by Tremor Sense", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aLithurge(at(2, 4), { earth: 1 }, ["tremorSense"])],
      monsters: [aMonster("bat", at(2, 2), 1, { darkness: 1 }, ["nocturnal"])],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "lithurge"), "magicMissile");

    // Assert
    expect(targets).toContainEqual(at(2, 2));
  });

  it("only loses its Darkness to Radiance it cancels", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPriest(at(2, 4))],
      monsters: [aMonster("bat", at(2, 2), 1, { darkness: 1 }, ["nocturnal"])],
    });

    // Act
    const next = performAction(state, "priest", "bless", at(2, 3));

    // Assert
    expect(getUnit(next, "bat")).toMatchObject({ hp: 1, tokens: [] });
  });

  it("takes 3 damage for each Radiance that survives alchemy", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPriest(at(2, 4))],
      monsters: [aMonster("bat", at(2, 2), 3, {}, ["nocturnal"])],
    });

    // Act
    const next = performAction(state, "priest", "bless", at(2, 3));

    // Assert
    expect(findUnit(next, "bat")).toBeUndefined();
  });

  it("burns when pushed onto a tile with Radiance", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [aMonster("bat", at(2, 2), 3, {}, ["nocturnal"])],
      tiles: [aTile(at(2, 1), { radiance: 1 })],
    });

    // Act
    const { state: next } = push(state, "bat", at(0, -1), 1, "fighter");

    // Assert
    expect(findUnit(next, "bat")).toBeUndefined();
  });

  it("is saved from the burn by Frozen", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPriest(at(2, 4))],
      monsters: [aMonster("bat", at(2, 2), 1, { ice: 1 }, ["nocturnal", "frozen"])],
    });

    // Act
    const next = performAction(state, "priest", "bless", at(2, 3));

    // Assert
    expect(getUnit(next, "bat")).toMatchObject({ hp: 1 });
  });
});

describe("Spirit Ward", () => {
  it("makes adjacent monsters immune to damage", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [aMonster("ogre", at(2, 2), 3), aMonster("shaman", at(2, 1), 2, { shield: 1 }, ["spiritWard"])],
    });

    // Act
    const next = attack(state, "fighter", ["ogre"], 2);

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 3 });
  });

  it("does not protect the Shaman itself", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 2))],
      monsters: [aMonster("shaman", at(2, 1), 2, { shield: 1 }, ["spiritWard"])],
    });

    // Act
    const next = attack(state, "fighter", ["shaman"], 1);

    // Assert
    expect(getUnit(next, "shaman")).toMatchObject({ hp: 1 });
  });

  it("lets two Shamans protect each other", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [
        aMonster("shaman", at(2, 2), 2, { shield: 1 }, ["spiritWard"]),
        aMonster("other", at(3, 2), 2, { shield: 1 }, ["spiritWard"]),
      ],
    });

    // Act
    const next = attack(state, "fighter", ["shaman", "other"], 1);

    // Assert
    expect(next.monsters.map(({ hp }) => hp)).toEqual([2, 2]);
  });

  it("is stopped while the Shaman is Frozen", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [
        aMonster("ogre", at(2, 2), 3),
        aMonster("shaman", at(2, 1), 2, { shield: 1, ice: 1 }, ["spiritWard", "frozen"]),
      ],
    });

    // Act
    const next = attack(state, "fighter", ["ogre"], 1);

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 2 });
  });

  it("keeps a warded Ogre from retaliating", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [
        aMonster("ogre", at(2, 2), 3, { sword: 1 }, ["retaliate"]),
        aMonster("shaman", at(2, 1), 2, { shield: 1 }, ["spiritWard"]),
      ],
    });

    // Act
    const next = attack(state, "fighter", ["ogre"], 1);

    // Assert
    expect(next.failure).toBeUndefined();
  });

  it("does nothing once the status has ended", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3))],
      monsters: [aMonster("ogre", at(2, 2), 3), aMonster("shaman", at(2, 1), 2)],
    });

    // Act
    const next = attack(state, "fighter", ["ogre"], 1);

    // Assert
    expect(getUnit(next, "ogre")).toMatchObject({ hp: 2 });
  });
});

describe("Spew", () => {
  it("darkens the tiles around the Toad after a hero acts", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 5))],
      monsters: [aMonster("toad", at(2, 1), 1, {}, ["spew"])],
    });

    // Act
    const next = performAction(state, "fighter", "windUp", at(0, 5));

    // Assert
    expect(tileCounts(next, at(2, 2))).toEqual({ darkness: 1 });
    expect(tileStatusesAt(next, at(2, 2))).toEqual([]);
  });

  it("floods a darkened tile around the Toad without adding Darkness", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 5))],
      monsters: [aMonster("toad", at(2, 1), 1, {}, ["spew"])],
      tiles: [aTile(at(2, 2), { darkness: 1 })],
    });

    // Act
    const next = performAction(state, "fighter", "windUp", at(0, 5));

    // Assert
    expect(tileCounts(next, at(2, 2))).toEqual({ darkness: 1 });
    expect(tileStatusesAt(next, at(2, 2))).toEqual(["darkOoze"]);
  });

  it("ignores the Darkness a unit carries", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 2), { darkness: 1 })],
      monsters: [aMonster("toad", at(2, 1), 1, {}, ["spew"])],
    });

    // Act
    const next = performAction(state, "fighter", "windUp", at(2, 2));

    // Assert
    expect(tileStatusesAt(next, at(2, 2))).toEqual([]);
  });

  it("advances the flood without deepening the old ooze", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 5))],
      monsters: [aMonster("toad", at(2, 1), 1, {}, ["spew"])],
      tiles: [aTile(at(2, 2), { darkness: 1 })],
      tileStatuses: [oozeAt(at(2, 2))],
    });

    // Act
    const next = performAction(state, "fighter", "windUp", at(0, 5));

    // Assert
    expect(tileCounts(next, at(2, 2))).toEqual({ darkness: 1 });
    expect(tileCounts(next, at(2, 3))).toEqual({ darkness: 1 });
  });

  it("is held back by Radiance on a tile", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 5))],
      monsters: [aMonster("toad", at(2, 1), 1, {}, ["spew"])],
      tiles: [aTile(at(2, 2), { radiance: 2 })],
    });

    // Act
    const next = performAction(state, "fighter", "windUp", at(0, 5));

    // Assert
    expect(tileCounts(next, at(2, 2))).toEqual({ radiance: 1 });
    expect(tileStatusesAt(next, at(2, 2))).toEqual([]);
  });

  it("harms a hero standing where the ooze arrives", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 2))],
      monsters: [aMonster("toad", at(2, 1), 1, {}, ["spew"])],
      tiles: [aTile(at(2, 2), { darkness: 1 })],
    });

    // Act
    const next = performAction(state, "fighter", "windUp", at(2, 2));

    // Assert
    expect(tileStatusesAt(next, at(2, 2))).toEqual(["darkOoze"]);
    expect(next.failure).toEqual({ heroId: "fighter", hazard: "darkOoze" });
  });

  it("leaves a hero standing in old ooze unharmed", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 2))],
      monsters: [aMonster("toad", at(2, 1), 1, {}, ["spew"])],
      tiles: [aTile(at(2, 2), { darkness: 1 })],
      tileStatuses: [oozeAt(at(2, 2))],
    });

    // Act
    const next = performAction(state, "fighter", "windUp", at(2, 2));

    // Assert
    expect(next.failure).toBeUndefined();
  });

  it("stops while the Toad is Frozen", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 5))],
      monsters: [aMonster("toad", at(2, 1), 1, { ice: 1 }, ["spew", "frozen"])],
    });

    // Act
    const next = performAction(state, "fighter", "windUp", at(0, 5));

    // Assert
    expect(next.tileStatuses).toEqual([]);
  });
});

describe("Dark Ooze", () => {
  it("fails the puzzle when an unprotected hero enters it", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 4))],
      tiles: [aTile(at(2, 3), { darkness: 1 })],
      tileStatuses: [oozeAt(at(2, 3))],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(next.failure).toEqual({ heroId: "fighter", hazard: "darkOoze" });
  });

  it("costs a Blocking hero 1 Shield", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 4), { shield: 2 }, ["blocking"])],
      tiles: [aTile(at(2, 3), { darkness: 1 })],
      tileStatuses: [oozeAt(at(2, 3))],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(next.failure).toBeUndefined();
    expect(unitCounts(next, "fighter")).toEqual({ shield: 1 });
  });

  it("is cleansed by a hero carrying Radiance into it", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 4), { radiance: 1 })],
      tiles: [aTile(at(2, 3), { darkness: 1 })],
      tileStatuses: [oozeAt(at(2, 3))],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(next.failure).toBeUndefined();
    expect(next.tileStatuses).toEqual([]);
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
