import { describe, expect, it } from "vitest";
import { aLevel, aPlacedHero, aPlacedMonster, aTile, at, withActions } from "../testing/testFactory";
import { commonestRejections, fillLevel, fitHitPoints, type FillOptions } from "./fill";
import type { Move } from "./moves";
import { parseSequence, type SequenceStep } from "./sequence";
import { verifySolution } from "./verify";

const options: FillOptions = {
  base: aLevel({}),
  seed: 1,
  maxAttempts: 2000,
  timeLimitMs: 60_000,
  kitTimeLimitMs: 5_000,
};

describe("fillLevel", () => {
  it("fills a board the sequence solves, needing every step and action", () => {
    // Arrange
    const steps = parseSequence("Priest move northwest, Fighter charge north");

    // Act
    const { level } = fillLevel(steps, { ...options, seed: 2 });

    // Assert
    expect(level && verifySolution(level, steps).passed).toBe(true);
  });

  it("gives each hero only the actions the sequence uses", () => {
    // Arrange
    const steps = parseSequence("Priest move northwest, Fighter charge north");

    // Act
    const { level } = fillLevel(steps, { ...options, seed: 2 });

    // Assert
    expect(level?.heroes.map(({ heroClass, actions }) => [heroClass, actions])).toEqual([
      ["Priest", ["diagonalMove"]],
      ["Fighter", ["charge"]],
    ]);
  });

  it("drops a step that cannot matter when allowed fewer steps, keeping a solution that needs every step", () => {
    // Arrange
    const steps = parseSequence("Priest pray, Priest move northwest, Fighter charge north");

    // Act
    const result = fillLevel(steps, { ...options, seed: 3, minSteps: 2 });

    // Assert
    expect(result.steps).toEqual(parseSequence("Priest move northwest, Fighter charge north"));
    expect(result.level && verifySolution(result.level, result.steps).passed).toBe(true);
  });

  it("reshapes a sequence with a step that cannot matter when padding, never ending below the asked length", () => {
    // Arrange
    const steps = parseSequence("Priest pray, Priest move northwest, Fighter charge north");

    // Act
    const result = fillLevel(steps, { ...options, seed: 2, padWith: ["Fighter", "Priest"] });

    // Assert
    expect(result.steps.length).toBeGreaterThanOrEqual(3);
    expect(result.steps.length).toBeLessThanOrEqual(6);
    expect(result.steps).not.toEqual(steps);
    expect(result.level && verifySolution(result.level, result.steps).passed).toBe(true);
  });

  it("keeps every asked step without a minimum", () => {
    // Arrange
    const steps = parseSequence("Priest pray, Priest move northwest, Fighter charge north");

    // Act
    const result = fillLevel(steps, { ...options, maxAttempts: 300 });

    // Assert
    expect(result.steps).toEqual(steps);
    expect(result.level).toBeUndefined();
  });

  it("never drops a pinned step, even one that cannot matter", () => {
    // Arrange
    const [pray, ...rest] = parseSequence("Priest pray, Priest move northwest, Fighter charge north");
    const pinnedPray: SequenceStep = { ...pray, role: { name: "kept" } };

    // Act
    const result = fillLevel([pinnedPray, ...rest], { ...options, maxAttempts: 300, minSteps: 2 });

    // Assert
    expect(result.steps).toContain(pinnedPray);
  });

  it("rejects every board whose motif is broken at the start", () => {
    // Arrange
    const steps = parseSequence("Priest move northwest, Fighter charge north");
    const motif = { brokenAtStart: () => "the motif is broken", brokenWhenSolved: () => undefined };

    // Act
    const result = fillLevel(steps, { ...options, seed: 2, maxAttempts: 300, motif });

    // Assert
    expect([result.level, commonestRejections(result)[0]?.[0]]).toEqual([undefined, "the motif is broken"]);
  });

  it("does not accept a solved board whose motif is not", () => {
    // Arrange
    const steps = parseSequence("Priest move northwest, Fighter charge north");
    const motif = { brokenAtStart: () => undefined, brokenWhenSolved: () => "the fake does not work" };

    // Act
    const result = fillLevel(steps, { ...options, seed: 2, maxAttempts: 300, motif });

    // Assert
    expect([result.level, commonestRejections(result)[0]?.[0]]).toEqual([undefined, "the fake does not work"]);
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

describe("fitHitPoints", () => {
  it("turns an undamaged monster that keeps a rat from fleeing into a wall", () => {
    // Arrange
    const level = aLevel({
      heroes: [withActions(aPlacedHero("Fighter", at(1, 3)), ["windUp", "pound"])],
      monsters: [aPlacedMonster("rat", at(1, 4), {}, 3), aPlacedMonster("ogre", at(1, 5))],
      tiles: [aTile(at(1, 3), { earth: 1 })],
    });
    const steps = parseSequence("Fighter wind up, Fighter pound south");
    const line: Move[] = [
      { heroId: "fighter", actionId: "windUp", target: at(1, 3) },
      { heroId: "fighter", actionId: "pound", target: at(1, 4) },
    ];

    // Act
    const fitted = fitHitPoints(level, steps, line);

    // Assert
    expect(typeof fitted === "string" ? fitted : { monsters: fitted.monsters, walls: fitted.walls }).toEqual({
      monsters: [aPlacedMonster("rat", at(1, 4), {}, 2)],
      walls: [at(1, 5)],
    });
  });
});
