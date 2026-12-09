import { describe, expect, it } from "vitest";
import { allPositions, samePosition, type Position } from "../board";
import { puzzleFromLevel, settledLevel } from "../level";
import type { PuzzleState } from "../puzzle";
import { hasStatus } from "../statuses";
import { aLevel, aPlacedHero, aPlacedMonster, at, tileCounts, unitCounts } from "../testing/testFactory";
import { countOf } from "../tokens";
import { attacksNeedingTokenOf, attacksProtectedBy, poisedHero, rolledOutPlan, type Clears, type Rollout } from "./motifs";
import { mulberry32 } from "./random";
import { isStepProblem } from "./remedies";
import { describeStep, type SequenceStep, type StepRole } from "./sequence";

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

  it("reports how far a step got when no rollout can play it", () => {
    // Arrange
    const level = aLevel({ heroes: [aPlacedHero("Fighter", at(2, 2))] });
    const misses: string[] = [];
    const rules = { reserved: [], report: (why: string) => void misses.push(why) };
    const neverFits: SequenceStep = { heroClass: "Fighter", actionId: "move", role: { name: "stays", fits: () => false } };

    // Act
    rolledOutPlan(mulberry32(1), level, [neverFits], rules, () => true);

    // Assert
    expect([...new Set(misses)]).toEqual(["no move fits its role"]);
  });

  it("remembers the token it gave a hero who could not pay", () => {
    // Arrange
    const level = aLevel({ heroes: [aPlacedHero("Fighter", at(2, 2))], monsters: [aPlacedMonster("imp", at(2, 3))] });

    // Act
    const rollout = rolledOutPlan(mulberry32(1), level, [{ heroClass: "Fighter", actionId: "shadowBlade" }], { reserved: [] }, () => true);

    // Assert
    expect(rollout?.gifts.map(({ piece }) => piece)).toEqual([{ kind: "held", type: "darkness", heroClass: "Fighter" }]);
  });

  it("puts a lead-in before a step whose hero cannot reach its goal yet", () => {
    // Arrange
    const level = aLevel({ heroes: [aPlacedHero("Priest", at(4, 5)), aPlacedHero("Rogue", at(0, 0))] });
    const reaching = (goal: Position): StepRole => ({
      name: "reaches the goal",
      fits: (_before, _move, after) => after.heroes.some(({ heroClass, position }) => heroClass === "Rogue" && samePosition(position, goal)),
    });
    const steps: SequenceStep[] = [
      { heroClass: "Priest", actionId: "pray" },
      { heroClass: "Rogue", actionId: "move", role: reaching(at(2, 1)) },
    ];
    const rules = { reserved: allPositions(), repositioning: { party: ["Priest" as const, "Rogue" as const], used: [] } };

    // Act
    const rollout = rolledOutPlan(mulberry32(1), level, steps, rules, () => true);

    // Assert
    expect(rollout?.steps.map(describeStep)).toEqual(["Priest Pray", "Rogue Skulk", "Rogue Move"]);
  });
});

describe("poisedHero", () => {
  it("brings in a hero holding a Shield when a Ward has nobody to protect", () => {
    // Arrange
    const isFighterBlocking = (state: PuzzleState) => state.heroes.some((hero) => hero.heroClass === "Fighter" && hasStatus(hero, "blocking"));
    const protectsFighter: Clears = (before, after) => !isFighterBlocking(before) && isFighterBlocking(after);

    // Act
    const poised = poisedHero(mulberry32(1), aLevel({}), { heroClass: "Priest", actionId: "ward" }, protectsFighter, {
      reserved: [],
      party: ["Priest", "Fighter"],
    });

    // Assert
    const start = isStepProblem(poised) ? undefined : puzzleFromLevel(settledLevel(poised));
    expect(start && unitCounts(start, "fighter")).toEqual({ shield: 1 });
  });
});
