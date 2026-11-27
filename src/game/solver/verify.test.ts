import { describe, expect, it } from "vitest";
import type { Position } from "../board";
import { aLevel, aPlacedHero, aPlacedMonster, at, withActions } from "../testing/testFactory";
import { parseSequence } from "./sequence";
import { verifySolution } from "./verify";

const steppingAside = parseSequence("Priest move northwest, Fighter charge north");

function aChargeLevel(priestAt: Position) {
  return aLevel({
    heroes: [
      withActions(aPlacedHero("Priest", priestAt), ["diagonalMove"]),
      withActions(aPlacedHero("Fighter", at(2, 5)), ["charge"]),
    ],
    monsters: [aPlacedMonster("goblin", at(2, 1), { arrow: 1 }, 1)],
  });
}

describe("verifySolution", () => {
  it("passes when every step and every action is needed", () => {
    // Arrange
    const level = aChargeLevel(at(2, 4));

    // Act
    const verification = verifySolution(level, steppingAside);

    // Assert
    expect(verification.passed).toBe(true);
    expect(verification.kit.map(({ needed }) => needed)).toEqual([true, true]);
  });

  it("reports a step and an action the win does not need", () => {
    // Arrange
    const level = aChargeLevel(at(1, 4));

    // Act
    const verification = verifySolution(level, steppingAside);

    // Assert
    expect(verification.passed).toBe(false);
    expect(verification.unneededSteps).toEqual([0]);
    expect(verification.kit.map(({ needed }) => needed)).toEqual([false, true]);
  });

  it("explains why the sequence cannot be played", () => {
    // Arrange
    const level = aLevel({
      heroes: [withActions(aPlacedHero("Fighter", at(2, 5)), ["charge"])],
      monsters: [aPlacedMonster("goblin", at(4, 5), { arrow: 1 }, 1)],
    });

    // Act
    const verification = verifySolution(level, parseSequence("Fighter charge north"));

    // Assert
    expect(verification.problem).toBe("Step 1 (Fighter Charge north) cannot be taken: it has no target north.");
  });
});
