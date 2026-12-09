import { describe, expect, it } from "vitest";
import { aPlacedHero, at } from "../testing/testFactory";
import { diagnosed } from "./crossingShortcuts";
import type { Move } from "./moves";
import { overwatchLineAt, overwatchLineLevel } from "./overwatchLine";
import type { SequenceStep } from "./sequence";

const DATE = "2026-12-09";
const EAST = at(1, 0);
const real: SequenceStep = { heroClass: "Priest", actionId: "bless" };
const crossing: SequenceStep = { heroClass: "Rogue", actionId: "move" };

describe("diagnosed", () => {
  it("names a crosser that reaches the far side behind the Goblin as getting across another way", () => {
    // Arrange
    const motif = overwatchLineAt(at(1, 1), EAST);
    const fitted = { ...overwatchLineLevel(DATE, motif, 2), heroes: [aPlacedHero("Rogue", at(0, 2))] };
    const shortcut: Move[] = [{ heroId: "rogue", actionId: "move", target: at(0, 0) }];

    // Act
    const diagnosis = diagnosed(fitted, [real, crossing], shortcut, { motif, real, crossing });

    // Assert
    expect(diagnosis.variant).toBe("acrossAnotherWay");
  });

  it("names a crosser that stays on its own side, with nothing needing it across, as crossing for nothing", () => {
    // Arrange
    const motif = overwatchLineAt(at(1, 1), EAST);
    const fitted = { ...overwatchLineLevel(DATE, motif, 2), heroes: [aPlacedHero("Rogue", at(2, 3))] };
    const shortcut: Move[] = [{ heroId: "rogue", actionId: "move", target: at(4, 3) }];

    // Act
    const diagnosis = diagnosed(fitted, [real, crossing], shortcut, { motif, real, crossing });

    // Assert
    expect(diagnosis).toEqual({ variant: "crossesForNothing", nearSide: 1 });
  });
});
