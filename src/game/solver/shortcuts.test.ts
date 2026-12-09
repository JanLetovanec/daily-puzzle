import { describe, expect, it } from "vitest";
import { settledLevel, type Level } from "../level";
import { aLevel, aPlacedHero, aPlacedMonster, at } from "../testing/testFactory";
import { fitHitPoints } from "./fill";
import type { Move } from "./moves";
import { mulberry32 } from "./random";
import type { SequenceStep } from "./sequence";
import { withoutShortcut } from "./shortcuts";
import { lineWithoutStep } from "./verify";

describe("withoutShortcut", () => {
  it("walls off a route that wins without the step it keeps needed", () => {
    // Arrange
    const level = aLevel({
      heroes: [aPlacedHero("Fighter", at(0, 0)), aPlacedHero("Rogue", at(1, 0))],
      monsters: [aPlacedMonster("imp", at(2, 2))],
    });
    const steps: SequenceStep[] = [
      { heroClass: "Rogue", actionId: "skulk" },
      { heroClass: "Fighter", actionId: "move" },
      { heroClass: "Fighter", actionId: "charge" },
    ];
    const line: Move[] = [
      { heroId: "rogue", actionId: "skulk", target: at(1, 1) },
      { heroId: "fighter", actionId: "move", target: at(2, 0) },
      { heroId: "fighter", actionId: "charge", target: at(2, 2) },
    ];
    const playsLine = (walled: Level) => typeof fitHitPoints(settledLevel(walled), steps, line) !== "string";

    // Act
    const result = withoutShortcut(mulberry32(1), level, steps, line, 0, { reserved: [], isSound: playsLine });

    // Assert
    const fitted = "level" in result ? fitHitPoints(settledLevel(result.level), steps, line) : "a shortcut is left";
    expect(typeof fitted === "string" ? fitted : lineWithoutStep(fitted, steps, 0)).toBeUndefined();
  });
});
