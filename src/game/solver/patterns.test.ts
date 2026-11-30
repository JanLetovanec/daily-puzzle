import { describe, expect, it } from "vitest";
import { placedMonsterAt } from "../level";
import { tokensOnTile } from "../puzzle";
import { MONSTER_TEMPLATES } from "../monsters";
import { aLevel, aPlacedHero, aPlacedMonster, aTile, at, counts, withActions } from "../testing/testFactory";
import type { Edits } from "./boardEdits";
import { hallowedGroundSetups, threatSetups } from "./patterns";
import { mulberry32 } from "./random";
import { parseSequence } from "./sequence";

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
