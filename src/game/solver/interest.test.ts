import { describe, expect, it } from "vitest";
import { aLevel, aPlacedHero, aPlacedMonster, aTile, at, withActions } from "../testing/testFactory";
import { interestOf } from "./interest";

describe("interestOf", () => {
  it("scores a walk onto an opposing floor token as alchemy that uses the floor", () => {
    // Arrange
    const level = aLevel({
      heroes: [withActions(aPlacedHero("Fighter", at(2, 5), { ice: 1 }), ["move"])],
      tiles: [aTile(at(2, 4), { fire: 1 })],
    });
    const line = [{ heroId: "fighter", actionId: "move" as const, target: at(2, 4) }];

    // Act
    const interest = interestOf(level, line);

    // Assert
    expect(interest).toEqual({ alchemy: 1, floorTokensUsed: 1, gimmicksDisarmed: 0, heroStartTokens: 1, score: 4 });
  });

  it("counts a monster pushed off the token its gimmick needs as disarmed", () => {
    // Arrange
    const level = aLevel({
      heroes: [withActions(aPlacedHero("Fighter", at(2, 2), { shield: 1 }), ["shieldBash"])],
      monsters: [aPlacedMonster("goblin", at(2, 1), {}, 2)],
      tiles: [aTile(at(2, 1), { arrow: 1 })],
    });
    const line = [{ heroId: "fighter", actionId: "shieldBash" as const, target: at(2, 1) }];

    // Act
    const { gimmicksDisarmed } = interestOf(level, line);

    // Assert
    expect(gimmicksDisarmed).toBe(1);
  });

  it("does not count a monster that starts without its gimmick's token as disarmed", () => {
    // Arrange
    const level = aLevel({
      heroes: [withActions(aPlacedHero("Fighter", at(2, 2)), ["move"])],
      monsters: [aPlacedMonster("goblin", at(0, 0), {}, 2)],
    });
    const line = [{ heroId: "fighter", actionId: "move" as const, target: at(2, 3) }];

    // Act
    const { gimmicksDisarmed } = interestOf(level, line);

    // Assert
    expect(gimmicksDisarmed).toBe(0);
  });

  it("gives the same score every time", () => {
    // Arrange
    const level = aLevel({
      heroes: [withActions(aPlacedHero("Fighter", at(2, 5), { ice: 1 }), ["move"])],
      tiles: [aTile(at(2, 4), { fire: 1 })],
    });
    const line = [{ heroId: "fighter", actionId: "move" as const, target: at(2, 4) }];

    // Act
    const scores = [interestOf(level, line), interestOf(level, line)];

    // Assert
    expect(scores[0]).toEqual(scores[1]);
  });
});
