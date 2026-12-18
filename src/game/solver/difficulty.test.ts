import { describe, expect, it } from "vitest";
import { puzzleFromLevel } from "../level";
import { aLevel, aPlacedHero, aPlacedMonster, at, withActions } from "../testing/testFactory";
import { difficultyOf } from "./difficulty";
import { parseSequence } from "./sequence";
import { checkSequence } from "./verify";

describe("difficultyOf", () => {
  it("counts the moves at each step that can still win", () => {
    // Arrange
    const level = aLevel({
      heroes: [withActions(aPlacedHero("Fighter", at(0, 5)), ["move", "charge"])],
      monsters: [aPlacedMonster("goblin", at(2, 1), { arrow: 1 }, 1)],
    });
    const { line } = checkSequence(level, parseSequence("Fighter move east, Fighter charge north"));
    expect(line).toBeDefined();

    // Act
    const difficulty = difficultyOf(puzzleFromLevel(level), line ?? [], 5000, 1000);

    // Assert
    expect(difficulty.choices).toEqual([
      { winning: 1, legal: 4, unsure: 0 },
      { winning: 1, legal: 1, unsure: 0 },
    ]);
    expect(difficulty.odds).toBeCloseTo(Math.log10(1 / 4));
    expect(difficulty).toMatchObject({ winningLines: 1, moveSets: 1, allLinesFound: true });
  });
});
