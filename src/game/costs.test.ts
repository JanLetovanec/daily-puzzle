import { describe, expect, it } from "vitest";
import { canPay, payCost } from "./costs";
import { aFighter, aPuzzle, aTile, at, tileCounts, unitCounts } from "./testing/testFactory";

describe("payCost", () => {
  it("pays from the tile first, then the reserve", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { sword: 2 })],
      tiles: [aTile(at(2, 3), { sword: 1 })],
    });

    // Act
    const { state: next, paid } = payCost(state, "fighter", { type: "sword", count: 2 });

    // Assert
    expect(paid).toBe(2);
    expect(tileCounts(next, at(2, 3))).toEqual({});
    expect(unitCounts(next, "fighter")).toEqual({ sword: 1 });
  });

  it("pays every token for an 'all' cost", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aFighter(at(2, 3), { shield: 2 })],
      tiles: [aTile(at(2, 3), { shield: 1 })],
    });

    // Act
    const { state: next, paid } = payCost(state, "fighter", { type: "shield", count: "all" });

    // Assert
    expect(paid).toBe(3);
    expect(tileCounts(next, at(2, 3))).toEqual({});
    expect(unitCounts(next, "fighter")).toEqual({});
  });
});

describe("canPay", () => {
  it("needs at least 1 token for an 'all' cost", () => {
    // Arrange
    const fighter = aFighter(at(2, 3));

    // Act
    const payable = canPay(aPuzzle({ heroes: [fighter] }), fighter, { type: "shield", count: "all" });

    // Assert
    expect(payable).toBe(false);
  });

  it("counts the tile and the reserve together", () => {
    // Arrange
    const fighter = aFighter(at(2, 3), { sword: 1 });
    const state = aPuzzle({ heroes: [fighter], tiles: [aTile(at(2, 3), { sword: 1 })] });

    // Act
    const payable = canPay(state, fighter, { type: "sword", count: 2 });

    // Assert
    expect(payable).toBe(true);
  });
});
