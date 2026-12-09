import { describe, expect, it } from "vitest";
import { actionTargets, performAction } from "./actions";
import { getHero, visibleTiles } from "./puzzle";
import { aFighter, aMonster, aPriest, aPuzzle, aRogue, aTile, at, fogAt } from "./testing/testFactory";

describe("Fog", () => {
  it("stops sight before the fogged tile", () => {
    // Arrange
    const state = aPuzzle({ tiles: [aTile(at(2, 3), { darkness: 1 })], tileStatuses: [fogAt(at(2, 3))] });

    // Act
    const seen = visibleTiles(state, at(2, 5));

    // Assert
    expect(seen).toContainEqual(at(2, 4));
    expect(seen).not.toContainEqual(at(2, 3));
    expect(seen).not.toContainEqual(at(2, 2));
  });

  it("lets a unit inside see only its own tile", () => {
    // Arrange
    const state = aPuzzle({ tiles: [aTile(at(2, 3), { darkness: 1 })], tileStatuses: [fogAt(at(2, 3))] });

    // Act
    const seen = visibleTiles(state, at(2, 3));

    // Assert
    expect(seen).toEqual([at(2, 3)]);
  });

  it("hides an adjacent unit from attacks that need sight", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aRogue(at(2, 4), { darkness: 1 })],
      monsters: [aMonster("rat", at(2, 3))],
      tiles: [aTile(at(2, 3), { darkness: 1 })],
      tileStatuses: [fogAt(at(2, 3))],
    });

    // Act
    const targets = actionTargets(state, getHero(state, "rogue"), "backstab");

    // Assert
    expect(targets).toEqual([]);
  });

  it("lets units walk through it", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 4))],
      tiles: [aTile(at(2, 3), { darkness: 1 })],
      tileStatuses: [fogAt(at(2, 3))],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 2));

    // Assert
    expect(getHero(next, "fighter").position).toEqual(at(2, 2));
  });

  it("hides a hero behind it from Overwatch", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(1, 3), { radiance: 1 })],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1 }, ["overwatch"])],
      tiles: [aTile(at(2, 1), { darkness: 1 })],
      tileStatuses: [fogAt(at(2, 1))],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 3));

    // Assert
    expect(next.failure).toBeUndefined();
  });

  it("lifts when a hero brings in more Radiance than its Darkness, so Overwatch sees the hero", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(1, 2), { radiance: 2 })],
      monsters: [aMonster("goblin", at(2, 0), 2, { arrow: 1 }, ["overwatch"])],
      tiles: [aTile(at(2, 2), { darkness: 1 })],
      tileStatuses: [fogAt(at(2, 2))],
    });

    // Act
    const next = performAction(state, "fighter", "move", at(2, 2));

    // Assert
    expect(next.tileStatuses).toEqual([]);
    expect(next.failure).toMatchObject({ gimmick: "overwatch" });
  });

  it("lifts when Bless cancels its Darkness", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPriest(at(0, 3))],
      tiles: [aTile(at(2, 3), { darkness: 1 })],
      tileStatuses: [fogAt(at(2, 3))],
    });

    // Act
    const next = performAction(state, "priest", "bless", at(1, 3));

    // Assert
    expect(next.tileStatuses).toEqual([]);
  });
});
