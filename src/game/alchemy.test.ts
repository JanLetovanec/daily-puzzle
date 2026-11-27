import { describe, expect, it } from "vitest";
import { gainTokens, putTokens } from "./alchemy";
import { aFighter, aPuzzle, aTile, at, tileCounts, unitCounts } from "./testing/testFactory";

describe("gainTokens", () => {
  it("cancels opposites on the unit 1:1", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { shield: 1 })] });

    // Act
    const next = gainTokens(state, "fighter", "sword", 2);

    // Assert
    expect(unitCounts(next, "fighter")).toEqual({ sword: 1 });
  });

  it("cancels opposites on the unit's tile before its own", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { shield: 1 })],
      tiles: [aTile(at(2, 3), { shield: 1 })],
    });

    // Act
    const next = gainTokens(state, "fighter", "sword", 1);

    // Assert
    expect(tileCounts(next, at(2, 3))).toEqual({});
    expect(unitCounts(next, "fighter")).toEqual({ shield: 1 });
  });

  it("stacks with tokens of the same type", () => {
    // Arrange
    const state = aPuzzle({ heroes: [aFighter(at(2, 3), { sword: 1, earth: 1 })] });

    // Act
    const next = gainTokens(state, "fighter", "sword", 2);

    // Assert
    expect(unitCounts(next, "fighter")).toEqual({ sword: 3, earth: 1 });
  });
});

describe("putTokens", () => {
  it("leaves the surplus of the larger side", () => {
    // Arrange
    const state = aPuzzle({ tiles: [aTile(at(0, 0), { fire: 3 })] });

    // Act
    const next = putTokens(state, at(0, 0), "ice", 2);

    // Assert
    expect(tileCounts(next, at(0, 0))).toEqual({ fire: 1 });
  });

  it("makes Shield cancel Arrows before Swords", () => {
    // Arrange
    const state = aPuzzle({ tiles: [aTile(at(0, 0), { sword: 1, arrow: 1 })] });

    // Act
    const next = putTokens(state, at(0, 0), "shield", 1);

    // Assert
    expect(tileCounts(next, at(0, 0))).toEqual({ sword: 1 });
  });

  it("cancels the unit's tokens after the tile's and keeps the surplus on the tile", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(1, 1), { darkness: 1 })],
      tiles: [aTile(at(1, 1), { darkness: 1 })],
    });

    // Act
    const next = putTokens(state, at(1, 1), "radiance", 3);

    // Assert
    expect(unitCounts(next, "fighter")).toEqual({});
    expect(tileCounts(next, at(1, 1))).toEqual({ radiance: 1 });
  });
});
