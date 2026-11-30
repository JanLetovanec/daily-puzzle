import { describe, expect, it } from "vitest";
import { ACTION_TRAITS, benefitsFrom, sequenceProblems } from "./feasibility";
import {
  generateSequences,
  paddedSequence,
  withBeneficiaryInserted,
  withStepInserted,
  type GenerateOptions,
} from "./generate";
import { mulberry32 } from "./random";
import { parseSequence, type SequenceStep } from "./sequence";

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

  it("leaves directions out unless asked for them", () => {
    // Act
    const without = generateSequences(options);
    const withDirections = generateSequences({ ...options, withDirections: true });

    // Assert
    const aimedSteps = (sequences: SequenceStep[][]) =>
      sequences.flat().filter(({ actionId }) => ["line", "diagonal"].includes(ACTION_TRAITS[actionId].aim));
    expect(aimedSteps(without.sequences).every(({ direction }) => direction === undefined)).toBe(true);
    expect(aimedSteps(withDirections.sequences).length).toBeGreaterThan(0);
    expect(aimedSteps(withDirections.sequences).every(({ direction }) => direction !== undefined)).toBe(true);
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

  it("follows Hallowed Ground with a push and ends on an attack or a push", () => {
    // Arrange
    const mustUse = parseSequence("Priest hallowed ground");

    // Act
    const { sequences } = generateSequences({ ...options, mustUse });

    // Assert
    expect(sequences).toHaveLength(10);
    for (const steps of sequences) {
      const afterHallowed = steps.slice(steps.findIndex(({ actionId }) => actionId === "hallowedGround") + 1);
      const last = steps[steps.length - 1];
      expect(afterHallowed.some(({ actionId }) => ACTION_TRAITS[actionId].pushes)).toBe(true);
      expect(ACTION_TRAITS[last.actionId].attacks || ACTION_TRAITS[last.actionId].pushes).toBe(true);
    }
  });

  it("pads a sequence to the asked length, keeping its steps in order and adding only unused sound actions", () => {
    // Arrange
    const steps = parseSequence("Priest move, Fighter charge");

    // Act
    const padded = paddedSequence(mulberry32(7), steps, 6, ["Fighter", "Priest"]);

    // Assert
    expect(padded).toHaveLength(6);
    expect(padded?.filter((step) => steps.includes(step))).toEqual(steps);
    expect(new Set(padded?.map(({ heroClass, actionId }) => `${heroClass} ${actionId}`)).size).toBe(6);
    expect(padded && sequenceProblems(padded)).toEqual([]);
  });

  it("inserts a wanted unused action no later than asked, keeping the sequence sound", () => {
    // Arrange
    const steps = parseSequence("Fighter move, Fighter sweep, Fighter charge");
    const isDefensive = ({ actionId }: SequenceStep) => actionId === "guard" || actionId === "ward";

    // Act
    const inserted = withStepInserted(mulberry32(3), steps, ["Fighter", "Priest"], isDefensive, 1);

    // Assert
    const added = inserted?.find((step) => !steps.includes(step));
    expect(added && isDefensive(added)).toBe(true);
    expect(inserted?.indexOf(added ?? steps[0])).toBeLessThanOrEqual(1);
    expect(inserted?.filter((step) => steps.includes(step))).toEqual(steps);
    expect(inserted && sequenceProblems(inserted)).toEqual([]);
  });

  it("inserts nothing when every wanted action is already used", () => {
    // Arrange
    const steps = parseSequence("Fighter guard, Fighter charge");

    // Act
    const inserted = withStepInserted(mulberry32(3), steps, ["Fighter"], ({ actionId }) => actionId === "guard", 2);

    // Assert
    expect(inserted).toBeUndefined();
  });

  it("splits the steps evenly between the heroes", () => {
    // Act
    const { sequences } = generateSequences({ ...options, minSteps: 10, maxSteps: 10 });

    // Assert
    const fighterSteps = sequences.map((steps) => steps.filter(({ heroClass }) => heroClass === "Fighter").length);
    expect(fighterSteps.every((count) => count === 5)).toBe(true);
  });

  it("pads with the hero that has fewer steps", () => {
    // Arrange
    const steps = parseSequence("Fighter wind up, Fighter sweep, Fighter charge");

    // Act
    const padded = paddedSequence(mulberry32(1), steps, 6, ["Fighter", "Priest"]);

    // Assert
    expect(padded?.filter(({ heroClass }) => heroClass === "Priest")).toHaveLength(3);
  });

  it("inserts a step that uses what a support step makes, after it", () => {
    // Arrange
    const steps = parseSequence("Fighter wind up, Fighter charge");

    // Act
    const inserted = withBeneficiaryInserted(mulberry32(1), steps, ["Fighter", "Priest"], 0);

    // Assert
    const added = inserted?.find((step) => !steps.includes(step));
    expect(added && benefitsFrom(steps[0], added)).toBe(true);
    expect(inserted?.indexOf(added ?? steps[0])).toBeGreaterThan(0);
  });

  it("follows a Haste with a repeat of an earlier step", () => {
    // Arrange
    const steps = parseSequence("Fighter charge, Priest haste, Fighter sweep");

    // Act
    const inserted = withBeneficiaryInserted(mulberry32(1), steps, ["Fighter", "Priest"], 1);

    // Assert
    const added = inserted?.find((step) => !steps.includes(step));
    expect(added).toEqual({ heroClass: "Fighter", actionId: "charge" });
    expect(inserted?.indexOf(added ?? steps[0])).toBeGreaterThan(1);
  });

  it("only uses the allowed heroes", () => {
    // Act
    const { sequences } = generateSequences({ ...options, heroClasses: ["Fighter"] });

    // Assert
    expect(sequences.flat().every(({ heroClass }) => heroClass === "Fighter")).toBe(true);
  });
});
