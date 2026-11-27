import { describe, expect, it } from "vitest";
import { sequenceProblems } from "./feasibility";
import { parseSequence } from "./sequence";

describe("sequenceProblems", () => {
  it("accepts a sequence that ends on an attack", () => {
    // Act
    const problems = sequenceProblems(parseSequence("Priest move northwest, Fighter charge north"));

    // Assert
    expect(problems).toEqual([]);
  });

  it("refuses to end on a step that cannot kill", () => {
    // Act
    const problems = sequenceProblems(parseSequence("Fighter charge north, Priest bless west"));

    // Assert
    expect(problems).toEqual([expect.stringContaining("ends on Priest Bless west, which cannot kill")]);
  });

  it("lets any step end the sequence once Hallowed Ground is in play", () => {
    // Act
    const problems = sequenceProblems(parseSequence("Priest hallowed ground east, Fighter shield bash north"));

    // Assert
    expect(problems).toEqual([]);
  });

  it("refuses to repeat an action unless a Haste comes in between", () => {
    // Act
    const repeated = sequenceProblems(parseSequence("Fighter sweep, Fighter sweep"));
    const hasted = sequenceProblems(parseSequence("Fighter sweep, Priest haste, Fighter sweep"));

    // Assert
    expect(repeated).toEqual([expect.stringContaining("Step 2 repeats Fighter Sweep")]);
    expect(hasted).toEqual([]);
  });

  it("refuses to start with a Haste, as nothing is used yet", () => {
    // Act
    const problems = sequenceProblems(parseSequence("Priest haste, Fighter sweep"));

    // Assert
    expect(problems).toEqual(["Step 1 (Priest Haste) has nothing to refresh yet."]);
  });

  it("refuses a direction the action cannot aim", () => {
    // Act
    const problems = sequenceProblems(parseSequence("Priest move north, Fighter charge north"));

    // Assert
    expect(problems).toEqual([expect.stringContaining("Step 1 (Priest Move north) cannot aim north")]);
  });
});
