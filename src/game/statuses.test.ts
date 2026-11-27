import { describe, expect, it } from "vitest";
import { endStatusesWithoutTokens } from "./statuses";
import { aMonster, aPuzzle, aTile, at, statusesOf } from "./testing/testFactory";

describe("endStatusesWithoutTokens", () => {
  it("ends a monster's gimmick once it has none of its token", () => {
    // Arrange
    const state = aPuzzle({ monsters: [aMonster("goblin", at(1, 1), 2, {}, ["overwatch"])] });

    // Act
    const next = endStatusesWithoutTokens(state);

    // Assert
    expect(statusesOf(next, "goblin")).toEqual([]);
  });

  it("keeps a monster's gimmick while its tile holds the token", () => {
    // Arrange
    const state = aPuzzle({
      monsters: [aMonster("goblin", at(1, 1), 2, {}, ["overwatch"])],
      tiles: [aTile(at(1, 1), { arrow: 1 })],
    });

    // Act
    const next = endStatusesWithoutTokens(state);

    // Assert
    expect(statusesOf(next, "goblin")).toEqual(["overwatch"]);
  });

  it("never ends Evasive", () => {
    // Arrange
    const state = aPuzzle({ monsters: [aMonster("rat", at(1, 1), 1, {}, ["evasive"])] });

    // Act
    const next = endStatusesWithoutTokens(state);

    // Assert
    expect(statusesOf(next, "rat")).toEqual(["evasive"]);
  });
});
