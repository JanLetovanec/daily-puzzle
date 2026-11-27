import { describe, expect, it } from "vitest";
import { aLevel } from "../testing/testFactory";
import { fillLevel, type FillOptions } from "./fill";
import { parseSequence } from "./sequence";
import { verifySolution } from "./verify";

const options: FillOptions = {
  base: aLevel({}),
  seed: 1,
  maxMonsters: 3,
  maxAttempts: 2000,
  timeLimitMs: 60_000,
  kitTimeLimitMs: 5_000,
};

describe("fillLevel", () => {
  it("fills a board the sequence solves, needing every step and action", () => {
    // Arrange
    const steps = parseSequence("Priest move northwest, Fighter charge north");

    // Act
    const { level } = fillLevel(steps, options);

    // Assert
    expect(level && verifySolution(level, steps).passed).toBe(true);
  });

  it("gives each hero only the actions the sequence uses", () => {
    // Arrange
    const steps = parseSequence("Priest move northwest, Fighter charge north");

    // Act
    const { level } = fillLevel(steps, options);

    // Assert
    expect(level?.heroes.map(({ heroClass, actions }) => [heroClass, actions])).toEqual([
      ["Priest", ["diagonalMove"]],
      ["Fighter", ["charge"]],
    ]);
  });

  it("does not try a sequence with an obvious problem", () => {
    // Arrange
    const steps = parseSequence("Fighter charge north, Priest bless west");

    // Act
    const { level, problems, attempts } = fillLevel(steps, options);

    // Assert
    expect(level).toBeUndefined();
    expect(problems).toEqual([expect.stringContaining("cannot kill")]);
    expect(attempts).toBe(0);
  });
});
