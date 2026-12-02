import { describe, expect, it } from "vitest";
import { puzzleFromLevel } from "../level";
import { aFighter, aLevel, aPlacedHero, aPriest, aPuzzle, at } from "../testing/testFactory";
import { parseSequence, sequenceMoves, stepMoves } from "./sequence";

describe("parseSequence", () => {
  it("reads each step's hero, action name and compass direction", () => {
    // Act
    const steps = parseSequence("Fighter charge north, priest Move NW; fighter wind up");

    // Assert
    expect(steps).toEqual([
      { heroClass: "Fighter", actionId: "charge", direction: at(0, -1) },
      { heroClass: "Priest", actionId: "diagonalMove", direction: at(-1, -1) },
      { heroClass: "Fighter", actionId: "windUp" },
    ]);
  });

  it("lists the hero's actions when it does not know one", () => {
    // Act
    const parse = () => parseSequence("Priest smite north");

    // Assert
    expect(parse).toThrow(/Priest has no action "smite".*Bless/);
  });
});

describe("stepMoves", () => {
  it("offers only the targets in the step's direction", () => {
    // Arrange
    const state = puzzleFromLevel(aLevel({ heroes: [aPlacedHero("Priest", at(2, 3))] }));

    // Act
    const moves = stepMoves(state, { heroClass: "Priest", actionId: "bless", direction: at(-1, 0) });

    // Assert
    expect(moves.map(({ target }) => target)).toEqual([at(1, 3), at(0, 3)]);
  });
});

describe("sequenceMoves", () => {
  it("plays Haste refreshing the action a later step repeats", () => {
    // Arrange
    const state = aPuzzle({
      heroes: [aPriest(at(2, 2), { radiance: 1 }), { ...aFighter(at(2, 3), { storm: 1 }), usedActionIds: ["windUp", "charge"] }],
    });
    const steps = parseSequence("Fighter wind up, Fighter charge, Priest haste, Fighter charge");

    // Act
    const moves = sequenceMoves(state, steps, 2);

    // Assert
    expect(moves.length).toBeGreaterThan(0);
    expect(moves.every(({ choice }) => choice === "charge")).toBe(true);
  });
});
