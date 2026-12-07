import { describe, expect, it } from "vitest";
import { samePosition } from "../board";
import type { ActionId, HeroClass } from "../heroes";
import { classActionIds, puzzleFromLevel, settledLevel, type Level } from "../level";
import { aLevel, aPlacedHero, aPlacedMonster, at, tileCounts, unitCounts } from "../testing/testFactory";
import { mulberry32 } from "./random";
import { describeStep, roleMoves, type SequenceStep } from "./sequence";
import { linkedBefore, playedForward, protectedBefore, setUp, type Setup } from "./setups";

const SEEDS = 12;
const EVERY_HERO: HeroClass[] = ["Fighter", "Priest", "Rogue"];
const SWEEP: SequenceStep = { heroClass: "Fighter", actionId: "sweep" };
const IMP_TILE = at(1, 2);
const SHADOW_BLADE: SequenceStep = { heroClass: "Fighter", actionId: "shadowBlade" };
const DUST_BOMB: SequenceStep = { heroClass: "Rogue", actionId: "dustBomb" };

function startOf(level: Level) {
  return puzzleFromLevel(settledLevel(level));
}

function stepsOtherThan(heroClass: HeroClass, kept: ActionId[]): SequenceStep[] {
  return classActionIds(heroClass)
    .filter((actionId) => !kept.includes(actionId))
    .map((actionId) => ({ heroClass, actionId }));
}

function sweepReadyLevel() {
  return aLevel({
    heroes: [aPlacedHero("Fighter", at(1, 1), { sword: 1 }), aPlacedHero("Priest", at(3, 4)), aPlacedHero("Rogue", at(4, 0))],
    monsters: [aPlacedMonster("imp", IMP_TILE)],
  });
}

function setupsOverSeeds(level: Level, reserved = [IMP_TILE]): Setup[] {
  return Array.from({ length: SEEDS }, (_, index) =>
    setUp(mulberry32(index + 1), level, SWEEP, { party: EVERY_HERO, used: [], reserved, tail: [] }),
  );
}

function consumersOf(setup: Setup) {
  return setup.steps.map(({ role }) => role?.name.split(":")[0]);
}

describe("setUp", () => {
  it("withholds the Sword the Sweep pays with and has Wind Up give it back first", () => {
    // Arrange
    const level = aLevel({ heroes: [aPlacedHero("Fighter", at(1, 1), { sword: 1 })], monsters: [aPlacedMonster("imp", IMP_TILE)] });
    const options = { party: ["Fighter" as const], used: stepsOtherThan("Fighter", ["sweep", "windUp"]), reserved: [], tail: [] };

    // Act
    const setup = setUp(mulberry32(1), level, SWEEP, options);

    // Assert
    expect({ steps: setup.steps.map(describeStep), tokens: unitCounts(startOf(setup.level), "fighter") }).toEqual({
      steps: ["Fighter Wind Up"],
      tokens: {},
    });
  });

  it("builds boards on which every setup step and then the prepared step play", () => {
    // Act
    const setups = setupsOverSeeds(sweepReadyLevel());

    // Assert
    const playing = setups.map((setup) => playedForward(startOf(setup.level), [...setup.steps, SWEEP]) !== undefined);
    expect(playing).toEqual(setups.map(() => true));
  });

  it("keeps the prepared step from playing at the start", () => {
    // Act
    const setups = setupsOverSeeds(sweepReadyLevel()).filter(({ steps }) => steps.length > 0);

    // Assert
    expect(setups.map((setup) => roleMoves(startOf(setup.level), SWEEP).length)).toEqual(setups.map(() => 0));
  });

  it("prepares a setup step with a setup step of its own", () => {
    // Act
    const depths = setupsOverSeeds(sweepReadyLevel()).map(({ depth }) => depth);

    // Assert
    expect(Math.max(...depths)).toBeGreaterThanOrEqual(2);
  });

  it("gives one step two setup steps", () => {
    // Act
    const setups = setupsOverSeeds(sweepReadyLevel());

    // Assert
    const hasBranch = setups.some((setup) =>
      consumersOf(setup).some((consumer, index, consumers) => consumers.indexOf(consumer) !== index),
    );
    expect(hasBranch).toBe(true);
  });

  it("never takes anything from a reserved tile", () => {
    // Arrange
    const level = sweepReadyLevel();

    // Act
    const setups = setupsOverSeeds(level);

    // Assert
    const reservedTiles = setups.map((setup) => {
      const start = startOf(setup.level);
      return { imp: start.monsters.find(({ position }) => samePosition(position, IMP_TILE))?.hp, tile: tileCounts(start, IMP_TILE) };
    });
    expect(reservedTiles).toEqual(setups.map(() => ({ imp: 1, tile: {} })));
  });
});

describe("linkedBefore", () => {
  function shadowBladeReadyLevel(rogueTile = at(2, 0)) {
    return aLevel({
      heroes: [aPlacedHero("Fighter", at(2, 2), { darkness: 1 }), aPlacedHero("Rogue", rogueTile, { earth: 1 })],
      monsters: [aPlacedMonster("imp", at(2, 3))],
    });
  }

  it("withholds the Darkness Shadow Blade pays with and has the Dust Bomb give it right before", () => {
    // Arrange
    const options = { party: EVERY_HERO, used: [], reserved: [at(2, 0)] };

    // Act
    const link = linkedBefore(mulberry32(1), shadowBladeReadyLevel(), [SHADOW_BLADE], SHADOW_BLADE, DUST_BOMB, options);

    // Assert
    const start = link && startOf(link.level);
    expect(link && start && { steps: link.steps.map(describeStep), fighter: unitCounts(start, "fighter") }).toEqual({
      steps: ["Rogue Dust Bomb"],
      fighter: {},
    });
  });

  it("moves a hero first when the Dust Bomb cannot reach the Fighter", () => {
    // Arrange
    const options = { party: EVERY_HERO, used: [], reserved: [at(0, 0)] };

    // Act
    const link = linkedBefore(mulberry32(1), shadowBladeReadyLevel(at(0, 0)), [SHADOW_BLADE], SHADOW_BLADE, DUST_BOMB, options);

    // Assert
    expect(link && { count: link.steps.length, last: describeStep(link.steps[1]) }).toEqual({ count: 2, last: "Rogue Dust Bomb" });
  });
});

describe("protectedBefore", () => {
  it("arms the monster an attack kills as a Fire Imp and has Guard protect the attacker right before", () => {
    // Arrange
    const level = aLevel({
      heroes: [aPlacedHero("Fighter", at(2, 2), { darkness: 1, shield: 1 })],
      monsters: [aPlacedMonster("ogre", at(2, 3), {}, 1)],
    });
    const guard: SequenceStep = { heroClass: "Fighter", actionId: "guard" };
    const options = { party: ["Fighter" as const], used: [], reserved: [] };

    // Act
    const link = protectedBefore(mulberry32(1), level, [SHADOW_BLADE], SHADOW_BLADE, guard, options);

    // Assert
    const start = link && startOf(link.level);
    expect(
      link &&
        start && {
          steps: link.steps.map(describeStep),
          target: start.monsters.map(({ kind }) => kind),
          isHarmedUnguarded: playedForward(start, [SHADOW_BLADE]) === undefined,
        },
    ).toEqual({ steps: ["Fighter Guard"], target: ["imp"], isHarmedUnguarded: true });
  });
});
