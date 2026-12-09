import { describe, expect, it } from "vitest";
import { puzzleFromLevel, settledLevel } from "../level";
import type { PuzzleState } from "../puzzle";
import { aFighter, aMonster, aPlacedHero, aPuzzle, aRogue, at, tileCounts } from "../testing/testFactory";
import { sequenceProblems } from "./feasibility";
import { fitHitPoints } from "./fill";
import type { Move } from "./moves";
import {
  crossingFits,
  isLineGuarded,
  overwatchLineAt,
  overwatchLineLevel,
  overwatchLinePlan,
  possibleCrossers,
  toolFits,
} from "./overwatchLine";
import { mulberry32 } from "./random";
import { playedAsStep } from "./sequence";

const DATE = "2026-11-26";
const EAST = at(1, 0);
const EVERY_HERO = ["Fighter", "Priest", "Rogue"] as const;
const PLAN_SEEDS = 5;
const PLANNING_TIME_MS = 60_000;
const fighterMove = (target: { column: number; row: number }): Move => ({ heroId: "fighter", actionId: "move", target });

function firstPlan(steps: number) {
  for (let seed = 1; seed <= PLAN_SEEDS; seed++) {
    const plan = overwatchLinePlan(mulberry32(seed), { heroClasses: [...EVERY_HERO], steps, date: DATE });
    if (plan) {
      return plan;
    }
  }
  return undefined;
}

function stepKind(roleName: string) {
  if (roleName.startsWith("prepares")) {
    return "prep";
  }
  if (roleName.endsWith("the Goblin's line")) {
    return "real";
  }
  if (roleName.startsWith("readies") || roleName.startsWith("lets")) {
    return "readies";
  }
  return roleName === "crosses the line" ? "crossing" : "after";
}

describe("overwatchLineLevel", () => {
  it("puts the Arrow on the Goblin's tile and Radiance on every tile it sees up to the edge", () => {
    // Arrange
    const motif = overwatchLineAt(at(1, 1), EAST);

    // Act
    const state = puzzleFromLevel(overwatchLineLevel(DATE, motif, 2));

    // Assert
    expect([at(1, 1), at(2, 1), at(3, 1), at(4, 1)].map((tile) => tileCounts(state, tile))).toEqual([
      { arrow: 1 },
      { radiance: 1 },
      { radiance: 1 },
      { radiance: 1 },
    ]);
  });
});

describe("isLineGuarded", () => {
  it("guards the line while the Goblin sees every tile of it", () => {
    // Arrange
    const motif = overwatchLineAt(at(1, 1), EAST);
    const state = puzzleFromLevel(overwatchLineLevel(DATE, motif, 2));

    // Act
    const isGuarded = isLineGuarded(state, motif);

    // Assert
    expect(isGuarded).toBe(true);
  });

  it("stops guarding once a unit in the line hides the tiles behind it", () => {
    // Arrange
    const motif = overwatchLineAt(at(1, 1), EAST);
    const level = overwatchLineLevel(DATE, motif, 2);
    const state = puzzleFromLevel({ ...level, heroes: [aPlacedHero("Fighter", at(3, 1))] });

    // Act
    const isGuarded = isLineGuarded(state, motif);

    // Assert
    expect(isGuarded).toBe(false);
  });

  it("does not stop a protected crossing hero", () => {
    // Arrange
    const motif = overwatchLineAt(at(1, 1), EAST);
    const level = overwatchLineLevel(DATE, motif, 2);
    const state = puzzleFromLevel({ ...level, heroes: [aPlacedHero("Fighter", at(0, 0), { shield: 1 }, ["blocking"])] });

    // Act
    const isGuarded = isLineGuarded(state, motif, "fighter");

    // Assert
    expect(isGuarded).toBe(false);
  });
});

describe("crossingFits", () => {
  it("fits a move that passes over a line tile", () => {
    // Arrange
    const fits = crossingFits(overwatchLineAt(at(1, 1), EAST), "fighter");

    // Act
    const crosses = fits(aPuzzle({ heroes: [aFighter(at(2, 0))] }), fighterMove(at(2, 2)), aPuzzle({ heroes: [aFighter(at(2, 2))] }));

    // Assert
    expect(crosses).toBe(true);
  });

  it("does not fit a move beside the line", () => {
    // Arrange
    const fits = crossingFits(overwatchLineAt(at(1, 1), EAST), "fighter");

    // Act
    const crosses = fits(aPuzzle({ heroes: [aFighter(at(0, 0))] }), fighterMove(at(2, 0)), aPuzzle({ heroes: [aFighter(at(2, 0))] }));

    // Assert
    expect(crosses).toBe(false);
  });

  it("does not fit a teleport that jumps over the line, since Overwatch never sees it enter", () => {
    // Arrange
    const fits = crossingFits(overwatchLineAt(at(1, 1), EAST), "rogue");
    const sneak: Move = { heroId: "rogue", actionId: "sneak", target: at(2, 2) };

    // Act
    const crosses = fits(aPuzzle({ heroes: [aRogue(at(2, 0))] }), sneak, aPuzzle({ heroes: [aRogue(at(2, 2))] }));

    // Assert
    expect(crosses).toBe(false);
  });

  it("fits a teleport that lands on the line", () => {
    // Arrange
    const fits = crossingFits(overwatchLineAt(at(1, 1), EAST), "rogue");
    const sneak: Move = { heroId: "rogue", actionId: "sneak", target: at(2, 1) };

    // Act
    const crosses = fits(aPuzzle({ heroes: [aRogue(at(2, 0))] }), sneak, aPuzzle({ heroes: [aRogue(at(2, 1))] }));

    // Assert
    expect(crosses).toBe(true);
  });
});

describe("toolFits", () => {
  it("counts a push only when it moves the Goblin", () => {
    // Arrange
    const motif = overwatchLineAt(at(1, 1), EAST);
    const before = aPuzzle({ monsters: [aMonster(motif.goblinId, at(1, 1), 2)] });
    const after = aPuzzle({ monsters: [aMonster(motif.goblinId, at(1, 2), 2)] });

    // Act
    const fits = toolFits("push", motif, "fighter")(before, fighterMove(at(1, 1)), after);

    // Assert
    expect(fits).toBe(true);
  });

  it("does not count killing the Goblin as blocking its line of sight", () => {
    // Arrange
    const motif = overwatchLineAt(at(1, 1), EAST);
    const before = aPuzzle({ monsters: [aMonster(motif.goblinId, at(1, 1), 1)] });

    // Act
    const fits = toolFits("losBlocking", motif, "fighter")(before, fighterMove(at(1, 1)), aPuzzle({}));

    // Assert
    expect(fits).toBe(false);
  });
});

describe("possibleCrossers", () => {
  it("leaves out the Priest, who has no attack beyond the line and no ally to target it once across", () => {
    // Act
    const crossers = possibleCrossers([...EVERY_HERO]);

    // Assert
    expect(crossers).toEqual(["Fighter", "Rogue"]);
  });
});

describe("overwatchLinePlan", () => {
  it(
    "plans the real tool's prep, then the real tool, then the crossing and its readying, then the rest",
    () => {
      // Act
      const plan = firstPlan(8);

      // Assert
      const kinds = plan?.steps.flatMap(({ role }) => (role ? [stepKind(role.name)] : []));
      expect(kinds?.join(" ")).toMatch(/^(prep )+real (readies )*crossing( readies| after)+$/);
    },
    PLANNING_TIME_MS,
  );

  it(
    "builds a board on which its preferred moves play every planned step without harm",
    () => {
      // Arrange
      const plan = firstPlan(0);
      const start: PuzzleState | undefined = plan && puzzleFromLevel(settledLevel(plan.base));

      // Act
      const end = plan?.steps.reduce<PuzzleState | undefined>((state, step) => {
        const move = plan.preferredMoves.get(step);
        return state && move && playedAsStep(state, step, move);
      }, start);

      // Assert
      expect(end && { played: true, failure: end.failure }).toEqual({ played: true, failure: undefined });
    },
    PLANNING_TIME_MS,
  );

  it(
    "builds a board whose monster HP can be fitted to its preferred moves",
    () => {
      // Arrange
      const plan = firstPlan(0);
      const preferred = plan?.steps.flatMap((step) => plan.preferredMoves.get(step) ?? []);

      // Act
      const fitted = plan && preferred && fitHitPoints(settledLevel(plan.base), plan.steps, preferred);

      // Assert
      expect(typeof fitted).toBe("object");
    },
    PLANNING_TIME_MS,
  );

  it(
    "plans a sound sequence that keeps the Overwatch line intact on the starting board",
    () => {
      // Act
      const plan = firstPlan(8);

      // Assert
      const problems = plan && [...sequenceProblems(plan.steps), plan.check.brokenAtStart(plan.base) ?? []].flat();
      expect(problems).toEqual([]);
    },
    PLANNING_TIME_MS,
  );
});
