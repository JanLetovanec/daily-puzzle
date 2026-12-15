import { describe, expect, it } from "vitest";
import { push, teleport } from "./movement";
import { getUnit } from "./puzzle";
import { aFighter, aMonster, aPuzzle, aTile, at, tileCounts, unitCounts } from "./testing/testFactory";

const RIGHT = at(1, 0);

describe("push", () => {
  it("moves the unit the full distance when nothing is in the way", () => {
    // Arrange
    const state = aPuzzle({ monsters: [aMonster("goblin", at(0, 0))] });

    // Act
    const { state: next, blocked } = push(state, "goblin", RIGHT, 2, "goblin");

    // Assert
    expect(blocked).toBe(false);
    expect(getUnit(next, "goblin").position).toEqual(at(2, 0));
  });

  it("stops dead before another unit", () => {
    // Arrange
    const state = aPuzzle({ monsters: [aMonster("goblin", at(0, 0)), aMonster("rat", at(2, 0))] });

    // Act
    const { state: next, blocked } = push(state, "goblin", RIGHT, 3, "goblin");

    // Assert
    expect(blocked).toBe(true);
    expect(getUnit(next, "goblin").position).toEqual(at(1, 0));
  });

  it("stops dead at the board edge", () => {
    // Arrange
    const state = aPuzzle({ monsters: [aMonster("goblin", at(3, 0))] });

    // Act
    const { state: next, blocked } = push(state, "goblin", RIGHT, 3, "goblin");

    // Assert
    expect(blocked).toBe(true);
    expect(getUnit(next, "goblin").position).toEqual(at(4, 0));
  });

  it("stops dead before a wall", () => {
    // Arrange
    const state = aPuzzle({ monsters: [aMonster("goblin", at(0, 0))], walls: [at(2, 0)] });

    // Act
    const { state: next, blocked } = push(state, "goblin", RIGHT, 3, "goblin");

    // Assert
    expect(blocked).toBe(true);
    expect(getUnit(next, "goblin").position).toEqual(at(1, 0));
  });

  it("resolves alchemy on each tile the unit is pushed onto", () => {
    // Arrange
    const state = aPuzzle({
      monsters: [aMonster("goblin", at(0, 0), 1, { fire: 2 })],
      tiles: [aTile(at(1, 0), { ice: 1 }), aTile(at(2, 0), { ice: 2 })],
    });

    // Act
    const { state: next } = push(state, "goblin", RIGHT, 2, "goblin");

    // Assert
    expect(unitCounts(next, "goblin")).toEqual({});
    expect(tileCounts(next, at(1, 0))).toEqual({});
    expect(tileCounts(next, at(2, 0))).toEqual({ ice: 1 });
  });
});

describe("teleport", () => {
  it("skips the tiles in between but resolves alchemy on arrival", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(0, 0), { sword: 2 })],
      tiles: [aTile(at(1, 0), { shield: 1 }), aTile(at(2, 0), { shield: 1 })],
    });

    // Act
    const next = teleport(state, "fighter", at(2, 0));

    // Assert
    expect(unitCounts(next, "fighter")).toEqual({ sword: 1 });
    expect(tileCounts(next, at(1, 0))).toEqual({ shield: 1 });
    expect(tileCounts(next, at(2, 0))).toEqual({});
  });
});
