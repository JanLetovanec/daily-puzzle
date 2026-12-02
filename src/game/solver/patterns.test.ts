import { describe, expect, it } from "vitest";
import { hasWall, heroAt, placedMonsterAt, puzzleFromLevel, type Level } from "../level";
import { tokensOnTile } from "../puzzle";
import { MONSTER_TEMPLATES } from "../monsters";
import type { Position } from "../board";
import { aLevel, aPlacedHero, aPlacedMonster, aTile, at, counts, withActions } from "../testing/testFactory";
import type { Edits } from "./boardEdits";
import { hallowedGroundSetups, lastBlowSetups, stuckStepSetups, threatSetups, zapChainSetup } from "./patterns";
import { mulberry32 } from "./random";
import { parseSequence, stepMoves, type SequenceStep } from "./sequence";

function isReady(level: Level, steps: SequenceStep[]) {
  return stepMoves(puzzleFromLevel(level), steps[0]).length > 0;
}

describe("hallowedGroundSetups", () => {
  it("lines a monster up to be pushed onto a tile the Priest can hallow", () => {
    // Arrange
    const level = aLevel({
      heroes: [
        withActions(aPlacedHero("Priest", at(0, 3), { radiance: 1 }), ["hallowedGround"]),
        withActions(aPlacedHero("Fighter", at(3, 5), { shield: 1 }), ["shieldBash"]),
      ],
      tiles: [aTile(at(2, 3), { earth: 1 })],
    });
    const steps = parseSequence("Priest hallowed ground east, Fighter shield bash north");
    const line = [{ heroId: "priest", actionId: "hallowedGround" as const, target: at(2, 3) }];
    const edits: Edits = { base: aLevel({}), random: mulberry32(1), tokenTypes: [] };

    // Act
    const prepared = hallowedGroundSetups(level, steps, line, edits).map((setup) => setup());

    // Assert
    expect(
      prepared.some(
        (candidate) =>
          candidate !== undefined &&
          placedMonsterAt(candidate, at(3, 4)) !== undefined &&
          counts(tokensOnTile(candidate, at(3, 3))).earth === 1,
      ),
    ).toBe(true);
  });
});

describe("stuckStepSetups", () => {
  it("puts a monster with a free tile behind it next to the Fighter, and Darkness to pay with", () => {
    // Arrange
    const level = aLevel({ heroes: [withActions(aPlacedHero("Fighter", at(2, 3)), ["shadowBlade"])] });
    const steps = parseSequence("Fighter shadow blade north");
    const edits: Edits = { base: aLevel({}), random: mulberry32(1), tokenTypes: [] };

    // Act
    const prepared = stuckStepSetups(level, steps, [], edits).flatMap((setup) => setup() ?? []);

    // Assert
    expect(prepared.length).toBeGreaterThan(0);
    expect(prepared.every((candidate) => placedMonsterAt(candidate, at(2, 2)) !== undefined)).toBe(true);
    expect(prepared.every((candidate) => stepMoves(puzzleFromLevel(candidate), steps[0]).length > 0)).toBe(true);
  });

  it("puts more Darkness on the Fighter's tile when an earlier Bless cancels some", () => {
    // Arrange
    const level = aLevel({
      heroes: [
        withActions(aPlacedHero("Priest", at(0, 3)), ["bless"]),
        withActions(aPlacedHero("Fighter", at(2, 3)), ["shadowBlade"]),
      ],
    });
    const steps = parseSequence("Priest bless, Fighter shadow blade north");
    const line = [{ heroId: "priest", actionId: "bless" as const, target: at(2, 3) }];
    const edits: Edits = { base: aLevel({}), random: mulberry32(1), tokenTypes: [] };

    // Act
    const prepared = stuckStepSetups(level, steps, line, edits).flatMap((setup) => setup() ?? []);

    // Assert
    expect(prepared.length).toBeGreaterThan(0);
    expect(prepared.every((candidate) => (counts(tokensOnTile(candidate, at(2, 3))).darkness ?? 0) >= 2)).toBe(true);
  });
  it("puts a monster next to the Rogue for Backstab, and Darkness to pay with", () => {
    // Arrange
    const level = aLevel({ heroes: [withActions(aPlacedHero("Rogue", at(2, 3)), ["backstab"])] });
    const steps = parseSequence("Rogue backstab north");
    const edits: Edits = { base: aLevel({}), random: mulberry32(1), tokenTypes: [] };

    // Act
    const prepared = stuckStepSetups(level, steps, [], edits).flatMap((setup) => setup() ?? []);

    // Assert
    expect(prepared.length).toBeGreaterThan(0);
    expect(prepared.every((candidate) => placedMonsterAt(candidate, at(2, 2)) !== undefined)).toBe(true);
    expect(prepared.every((candidate) => isReady(candidate, steps))).toBe(true);
  });

  it("puts a monster in the Rogue's sight for Blind", () => {
    // Arrange
    const level = aLevel({ heroes: [withActions(aPlacedHero("Rogue", at(2, 3)), ["blind"])] });
    const steps = parseSequence("Rogue blind east");
    const edits: Edits = { base: aLevel({}), random: mulberry32(1), tokenTypes: [] };

    // Act
    const prepared = stuckStepSetups(level, steps, [], edits).flatMap((setup) => setup() ?? []);

    // Assert
    expect(prepared.length).toBeGreaterThan(0);
    expect(prepared.every((candidate) => candidate.monsters.some(({ position }) => position.row === 3))).toBe(true);
    expect(prepared.every((candidate) => isReady(candidate, steps))).toBe(true);
  });

  it("puts Darkness on a free tile in the Rogue's sight for Sneak", () => {
    // Arrange
    const level = aLevel({ heroes: [withActions(aPlacedHero("Rogue", at(2, 3), { darkness: 1 }), ["sneak"])] });
    const steps = parseSequence("Rogue sneak west");
    const edits: Edits = { base: aLevel({}), random: mulberry32(1), tokenTypes: [] };

    // Act
    const prepared = stuckStepSetups(level, steps, [], edits).flatMap((setup) => setup() ?? []);

    // Assert
    const darkWest = (candidate: Level) =>
      [at(0, 3), at(1, 3)].some((tile) => counts(tokensOnTile(candidate, tile)).darkness === 1);
    expect(prepared.length).toBeGreaterThan(0);
    expect(prepared.every(darkWest)).toBe(true);
    expect(prepared.every((candidate) => isReady(candidate, steps))).toBe(true);
  });

  it("puts a monster next to the Rogue for Flank and moves another hero beyond it", () => {
    // Arrange
    const level = aLevel({
      heroes: [withActions(aPlacedHero("Rogue", at(2, 3)), ["flank"]), withActions(aPlacedHero("Fighter", at(0, 0)), ["move"])],
    });
    const steps = parseSequence("Rogue flank north");
    const edits: Edits = { base: aLevel({}), random: mulberry32(1), tokenTypes: [] };

    // Act
    const prepared = stuckStepSetups(level, steps, [], edits).flatMap((setup) => setup() ?? []);

    // Assert
    expect(prepared.length).toBeGreaterThan(0);
    expect(prepared.every((candidate) => placedMonsterAt(candidate, at(2, 2)) !== undefined)).toBe(true);
    expect(prepared.every((candidate) => heroAt(candidate, at(2, 1))?.heroClass === "Fighter")).toBe(true);
  });
});

describe("zapChainSetup", () => {
  const shieldBash = {
    steps: parseSequence("Fighter shield bash north"),
    line: [{ heroId: "fighter", actionId: "shieldBash" as const, target: at(2, 2) }],
  };

  it("links a monster that must outlive its last hit to the zapper with Storm", () => {
    // Arrange
    const level = aLevel({
      heroes: [withActions(aPlacedHero("Fighter", at(2, 3), { shield: 1 }), ["shieldBash"])],
      monsters: [aPlacedMonster("ogre", at(2, 2))],
    });

    // Act
    const prepared = zapChainSetup(level, shieldBash.steps, shieldBash.line, "Fighter");

    // Assert
    const storm = (position: Position) => (prepared ? counts(tokensOnTile(prepared, position)).storm : undefined);
    expect([storm(at(2, 3)), storm(at(2, 2)), storm(at(2, 1))]).toEqual([2, 1, 1]);
  });

  it("routes the Storm around Earth", () => {
    // Arrange
    const level = aLevel({
      heroes: [withActions(aPlacedHero("Fighter", at(2, 3), { shield: 1 }), ["shieldBash"])],
      monsters: [aPlacedMonster("ogre", at(2, 2))],
      tiles: [aTile(at(2, 2), { earth: 1 })],
    });

    // Act
    const prepared = zapChainSetup(level, shieldBash.steps, shieldBash.line, "Fighter");

    // Assert
    expect(prepared && counts(tokensOnTile(prepared, at(2, 2)))).toEqual({ earth: 1 });
    expect(prepared && counts(tokensOnTile(prepared, at(2, 1))).storm).toBe(1);
  });
});

describe("threatSetups", () => {
  it("turns a monster into a harmful one or adds one near a guarding hero", () => {
    // Arrange
    const level = aLevel({
      heroes: [withActions(aPlacedHero("Fighter", at(2, 3), { shield: 1 }), ["guard"])],
      monsters: [aPlacedMonster("rat", at(0, 0))],
    });
    const steps = parseSequence("Fighter guard");
    const line = [{ heroId: "fighter", actionId: "guard" as const, target: at(2, 3) }];
    const edits: Edits = { base: aLevel({}), random: mulberry32(1), tokenTypes: [] };

    // Act
    const threatened = threatSetups(level, steps, line, 0, edits).map((setup) => setup());

    // Assert
    const harmful = (candidate: typeof level | undefined) =>
      candidate?.monsters.filter(({ kind }) => MONSTER_TEMPLATES[kind].gimmick !== "evasive") ?? [];
    expect(threatened.length).toBeGreaterThan(0);
    expect(threatened.every((candidate) => harmful(candidate).length === 1)).toBe(true);
    expect(threatened.some((candidate) => placedMonsterAt(candidate ?? level, at(0, 0))?.kind !== "rat")).toBe(true);
  });
});

describe("lastBlowSetups", () => {
  it("offers a wall behind the monster the last step pushes, so the push is blocked", () => {
    // Arrange
    const level = aLevel({
      heroes: [withActions(aPlacedHero("Fighter", at(2, 3), { earth: 1 }), ["pound"])],
      monsters: [aPlacedMonster("rat", at(2, 4))],
    });
    const steps = parseSequence("Fighter pound");
    const line = [{ heroId: "fighter", actionId: "pound" as const, target: at(2, 4) }];
    const edits: Edits = { base: aLevel({}), random: mulberry32(1), tokenTypes: [] };

    // Act
    const prepared = lastBlowSetups(level, steps, line, edits).map((setup) => setup());

    // Assert
    expect(prepared.some((candidate) => candidate !== undefined && hasWall(candidate, at(2, 5)))).toBe(true);
  });
});
