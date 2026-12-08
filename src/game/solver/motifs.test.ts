import { describe, expect, it } from "vitest";
import { puzzleFromLevel, settledLevel } from "../level";
import { aLevel, aPlacedHero, aPlacedMonster, at, tileCounts, unitCounts } from "../testing/testFactory";
import { countOf } from "../tokens";
import { attacksNeedingTokenOf, attacksProtectedBy, rolledOutPlan, type Rollout } from "./motifs";
import { mulberry32 } from "./random";
import { describeStep } from "./sequence";

describe("attacksNeedingTokenOf", () => {
  it("finds another hero's attack that spends what the fake produces", () => {
    // Act
    const attacks = attacksNeedingTokenOf({ heroClass: "Rogue", actionId: "dustBomb" }, ["Fighter", "Priest", "Rogue"], []);

    // Assert
    expect(attacks.map(describeStep)).toEqual(["Fighter Shadow Blade"]);
  });

  it("finds nothing for a fake that produces no token", () => {
    // Act
    const attacks = attacksNeedingTokenOf({ heroClass: "Fighter", actionId: "guard" }, ["Fighter", "Priest", "Rogue"], []);

    // Assert
    expect(attacks).toEqual([]);
  });
});

describe("attacksProtectedBy", () => {
  it("finds only the Fighter's own attacks for its Guard", () => {
    // Act
    const attacks = attacksProtectedBy({ heroClass: "Fighter", actionId: "guard" }, ["Fighter", "Priest", "Rogue"], []);

    // Assert
    expect([...new Set(attacks.map(({ heroClass }) => heroClass))]).toEqual(["Fighter"]);
  });
});

describe("rolledOutPlan", () => {
  it("puts a needed token on the hero's tile when holding it would leave the rollout unsound", () => {
    // Arrange
    const level = aLevel({ heroes: [aPlacedHero("Fighter", at(2, 2))], monsters: [aPlacedMonster("imp", at(2, 3))] });
    const holdsNoDarkness = ({ level: rolled }: Rollout) => rolled.heroes.every(({ tokens }) => countOf(tokens, "darkness") === 0);
    const rules = { reserved: [], staysSound: holdsNoDarkness };

    // Act
    const rollout = rolledOutPlan(mulberry32(1), level, [{ heroClass: "Fighter", actionId: "shadowBlade" }], rules, () => true);

    // Assert
    const start = rollout && puzzleFromLevel(settledLevel(rollout.level));
    expect(start && { onFighter: unitCounts(start, "fighter"), isOnTile: (tileCounts(start, at(2, 2)).darkness ?? 0) > 0 }).toEqual({
      onFighter: {},
      isOnTile: true,
    });
  });
});
