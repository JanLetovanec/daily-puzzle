import { describe, expect, it } from "vitest";
import { ACTION_TRAITS, benefitsFrom, sequenceProblems } from "./feasibility";
import {
  generateSequences,
  paddedSequence,
  withBeneficiaryInserted,
  withFinisherAppended,
  withRepeatInserted,
  withStepInserted,
  type GenerateOptions,
} from "./generate";
import { mulberry32 } from "./random";
import { heroesIn, parseSequence, type SequenceStep } from "./sequence";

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

  it("ends on an unused attack when one is left", () => {
    // Arrange
    const steps = parseSequence("Priest pray, Fighter charge");

    // Act
    const appended = withFinisherAppended(mulberry32(1), steps, ["Fighter", "Priest"]);

    // Assert
    expect(appended?.slice(0, 2)).toEqual(steps);
    expect(appended?.slice(2).map(({ actionId }) => ACTION_TRAITS[actionId].attacks)).toEqual([true]);
  });

  it("ends on Haste and a repeat of an earlier attack when every attack is used", () => {
    // Arrange
    const steps = parseSequence("Fighter charge, Fighter sweep, Fighter shadow blade, Fighter pound, Fighter zap");

    // Act
    const appended = withFinisherAppended(mulberry32(1), steps, ["Fighter", "Priest"]);

    // Assert
    const [haste, repeated] = appended?.slice(steps.length) ?? [];
    expect(haste).toEqual({ heroClass: "Priest", actionId: "haste" });
    expect(steps).toContainEqual(repeated);
  });

  it("repeats an earlier wanted step after a new Haste, both before the given step", () => {
    // Arrange
    const steps = parseSequence("Fighter guard, Fighter move, Fighter charge");
    const isGuard = ({ actionId }: SequenceStep) => actionId === "guard";

    // Act
    const inserted = withRepeatInserted(mulberry32(1), steps, ["Fighter", "Priest"], isGuard, 2);

    // Assert
    const actionIds = inserted?.map(({ actionId }) => actionId) ?? [];
    expect(actionIds.indexOf("haste")).toBeGreaterThan(0);
    expect(actionIds.lastIndexOf("guard")).toBeGreaterThan(actionIds.indexOf("haste"));
    expect(actionIds.at(-1)).toBe("charge");
  });

  it("ends on Haste and Zap again when Zap is the wanted finisher and already used", () => {
    // Arrange
    const steps = parseSequence("Fighter zap, Fighter charge");
    const isZap = ({ actionId }: SequenceStep) => actionId === "zap";

    // Act
    const appended = withFinisherAppended(mulberry32(1), steps, ["Fighter", "Priest"], isZap);

    // Assert
    expect(appended?.slice(steps.length).map(({ actionId }) => actionId)).toEqual(["haste", "zap"]);
  });

  it("picks a party of 2 or 3 of the heroes, each with at least one step", () => {
    // Act
    const { sequences } = generateSequences({
      ...options,
      minSteps: 10,
      maxSteps: 10,
      heroClasses: ["Fighter", "Priest", "Rogue"],
      count: 20,
    });

    // Assert
    expect(sequences).toHaveLength(20);
    expect(new Set(sequences.map((steps) => heroesIn(steps).length))).toEqual(new Set([2, 3]));
  });

  it("follows each Priest step that makes something with a step that uses it", () => {
    // Act
    const { sequences } = generateSequences({ ...options, minSteps: 10, maxSteps: 10, count: 20 });

    // Assert
    const makers = ["pray", "bless", "holyFire", "hallowedGround", "haste"];
    const isPaired = (steps: SequenceStep[], index: number) => {
      const support = steps[index];
      const earlier = steps.slice(0, index);
      return steps
        .slice(index + 1)
        .some((step) =>
          support.actionId === "haste"
            ? earlier.some(({ heroClass, actionId }) => heroClass === step.heroClass && actionId === step.actionId)
            : benefitsFrom(support, step),
        );
    };
    const pairings = sequences.flatMap((steps) =>
      steps.flatMap((step, index) => (makers.includes(step.actionId) ? [isPaired(steps, index)] : [])),
    );
    expect(pairings.length).toBeGreaterThan(0);
    expect(pairings.every(Boolean)).toBe(true);
  });

  it("repeats an earlier Smite after a Haste", () => {
    // Arrange
    const mustUse = parseSequence("Fighter smite, Priest haste");

    // Act
    const { sequences } = generateSequences({ ...options, minSteps: 6, maxSteps: 6, mustUse, count: 10 });

    // Assert
    const smiteFirst = sequences.filter(
      (steps) =>
        steps.findIndex(({ actionId }) => actionId === "smite") < steps.findIndex(({ actionId }) => actionId === "haste"),
    );
    expect(smiteFirst.length).toBeGreaterThan(0);
    expect(smiteFirst.every((steps) => steps.filter(({ actionId }) => actionId === "smite").length === 2)).toBe(true);
  });

  it("only uses the allowed heroes", () => {
    // Act
    const { sequences } = generateSequences({ ...options, heroClasses: ["Fighter"] });

    // Assert
    expect(sequences.flat().every(({ heroClass }) => heroClass === "Fighter")).toBe(true);
  });
});
