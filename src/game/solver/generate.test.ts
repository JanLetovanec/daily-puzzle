import { describe, expect, it } from "vitest";
import { sequenceProblems } from "./feasibility";
import { generateSequences, type GenerateOptions } from "./generate";
import { parseSequence } from "./sequence";

const options: GenerateOptions = {
  minSteps: 4,
  maxSteps: 4,
  heroClasses: ["Fighter", "Priest"],
  mustUse: [],
  count: 10,
  seed: 1,
  maxAttempts: 10_000,
};

describe("generateSequences", () => {
  it("generates distinct sequences of the asked length with no obvious problem", () => {
    // Act
    const { sequences } = generateSequences(options);

    // Assert
    expect(sequences).toHaveLength(10);
    expect(new Set(sequences.map((steps) => JSON.stringify(steps))).size).toBe(10);
    expect(sequences.every((steps) => steps.length === 4 && sequenceProblems(steps).length === 0)).toBe(true);
  });

  it("uses every action it must, keeping a given direction", () => {
    // Arrange
    const mustUse = parseSequence("Priest bless west, Fighter wind up");

    // Act
    const { sequences } = generateSequences({ ...options, mustUse });

    // Assert
    expect(sequences).toHaveLength(10);
    for (const steps of sequences) {
      expect(steps).toEqual(expect.arrayContaining(mustUse));
    }
  });

  it("only uses the allowed heroes", () => {
    // Act
    const { sequences } = generateSequences({ ...options, heroClasses: ["Fighter"] });

    // Assert
    expect(sequences.flat().every(({ heroClass }) => heroClass === "Fighter")).toBe(true);
  });
});
