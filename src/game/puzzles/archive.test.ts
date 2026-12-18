import { describe, expect, it } from "vitest";
import { levelProblems } from "../level";
import { checkSequence } from "../solver/verify";
import { parseSequence } from "../solver/sequence";
import { aLevel, aPlacedHero, aPlacedMonster, at, withActions } from "../testing/testFactory";
import { parseArchive, shortTitle, withArchived, type ArchivedPuzzle } from "./archive";
import { ARCHIVE } from "./archivedPuzzles";

const level = aLevel({
  heroes: [withActions(aPlacedHero("Fighter", at(2, 5)), ["charge"])],
  monsters: [aPlacedMonster("goblin", at(2, 1), { arrow: 1 }, 1)],
});

const entry = { addedOn: "2026-11-27", generator: "Hand-made" as const, solution: "Fighter Charge north", level };

describe("every archived puzzle", () => {
  it("has a unique id", () => {
    // Act
    const ids = ARCHIVE.map(({ id }) => id);

    // Assert
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const { id, solution, level: archivedLevel } of ARCHIVE) {
    it(`#${id} is a valid level that starts after alchemy`, () => {
      // Act
      const problems = levelProblems(archivedLevel);

      // Assert
      expect(problems).toEqual([]);
    });

    it(`#${id} is still solved by its solution, needing every step: ${solution}`, () => {
      // Act
      const { problem, unneededSteps } = checkSequence(archivedLevel, parseSequence(solution));

      // Assert
      expect(problem).toBeUndefined();
      expect(unneededSteps).toEqual([]);
    });
  }
});

describe("parseArchive", () => {
  it("refuses an entry whose solution is not a sequence", () => {
    // Arrange
    const archived = [{ id: "1", ...entry, solution: "Fighter juggle north" }];

    // Act
    const parse = () => parseArchive(archived);

    // Assert
    expect(parse).toThrow(/no action "juggle"/);
  });

  it("refuses an entry tagged with a generator it does not know", () => {
    // Arrange
    const archived = [{ id: "1", ...entry, generator: "Dice roll" }];

    // Act
    const parse = () => parseArchive(archived);

    // Assert
    expect(parse).toThrow(/"generator" must be one of/);
  });

  it("keeps a puzzle's name", () => {
    // Arrange
    const archived = [{ id: "1", name: "Shepherd", ...entry }];

    // Act
    const [puzzle] = parseArchive(archived);

    // Assert
    expect(shortTitle(puzzle)).toBe("Shepherd");
  });

  it("titles a puzzle without a name by its number", () => {
    // Arrange
    const archived = [{ id: "7", ...entry }];

    // Act
    const [puzzle] = parseArchive(archived);

    // Assert
    expect(shortTitle(puzzle)).toBe("#7");
  });

  it("keeps a known label", () => {
    // Arrange
    const archived = [{ id: "1", ...entry, label: "hard" }];

    // Act
    const [puzzle] = parseArchive(archived);

    // Assert
    expect(puzzle.label).toBe("hard");
  });

  it("refuses a label it does not know", () => {
    // Arrange
    const archived = [{ id: "1", ...entry, label: "spicy" }];

    // Act
    const parse = () => parseArchive(archived);

    // Assert
    expect(parse).toThrow(/"label" must be one of hard/);
  });
});

describe("withArchived", () => {
  it("gives a new puzzle the next id", () => {
    // Arrange
    const archive: ArchivedPuzzle[] = [{ id: "4", ...entry, solution: "Fighter Charge east" }];

    // Act
    const { puzzle, isNew } = withArchived(archive, entry);

    // Assert
    expect(isNew).toBe(true);
    expect(puzzle.id).toBe("5");
  });

  it("does not archive the same board and solution twice", () => {
    // Arrange
    const archive: ArchivedPuzzle[] = [{ id: "1", ...entry }];

    // Act
    const { puzzle, isNew } = withArchived(archive, { ...entry, addedOn: "2026-12-01" });

    // Assert
    expect(isNew).toBe(false);
    expect(puzzle.id).toBe("1");
  });
});
