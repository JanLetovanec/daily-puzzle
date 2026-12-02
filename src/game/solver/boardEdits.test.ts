import { describe, expect, it } from "vitest";
import { placedMonsterAt } from "../level";
import { MONSTER_TEMPLATES } from "../monsters";
import { tokensOnTile } from "../puzzle";
import { tokenNeededFor } from "../statuses";
import { aLevel, aPlacedHero, aPlacedMonster, aTile, at, counts } from "../testing/testFactory";
import { withHeroTokens, withMonsterAt, withMonsterMoved, withoutGimmick, type Edits } from "./boardEdits";
import { mulberry32 } from "./random";

function editsFor(seed: number): Edits {
  return { base: aLevel({}), random: mulberry32(seed), tokenTypes: [] };
}

describe("withMonsterAt", () => {
  it.each(Array.from({ length: 20 }, (_, index) => index + 1))(
    "puts the monster's gimmick token on the floor under it (seed %i)",
    (seed) => {
      // Act
      const level = withMonsterAt(aLevel({}), editsFor(seed), at(1, 1));

      // Assert
      const monster = level && placedMonsterAt(level, at(1, 1));
      const gimmickToken = monster && tokenNeededFor(MONSTER_TEMPLATES[monster.kind].gimmick);
      expect(monster?.tokens).toEqual([]);
      expect(gimmickToken === undefined || (level && counts(tokensOnTile(level, at(1, 1)))[gimmickToken])).toBeTruthy();
    },
  );
});

describe("withMonsterMoved", () => {
  it("carries the gimmick token along to the new tile", () => {
    // Arrange
    const goblin = aPlacedMonster("goblin", at(1, 1));
    const level = aLevel({ monsters: [goblin], tiles: [aTile(at(1, 1), { arrow: 2, fire: 1 })] });

    // Act
    const moved = withMonsterMoved(level, goblin, at(1, 2));

    // Assert
    expect(counts(tokensOnTile(moved, at(1, 1)))).toEqual({ fire: 1 });
    expect(counts(tokensOnTile(moved, at(1, 2)))).toEqual({ arrow: 2 });
  });
});

describe("withoutGimmick", () => {
  it("removes the gimmick's token from the monster and its tile, keeping other tokens", () => {
    // Arrange
    const ogre = aPlacedMonster("ogre", at(1, 1), { sword: 1 });
    const level = aLevel({ monsters: [ogre], tiles: [aTile(at(1, 1), { sword: 2, fire: 1 })] });

    // Act
    const disarmed = withoutGimmick(level, ogre);

    // Assert
    expect(counts(tokensOnTile(disarmed, at(1, 1)))).toEqual({ fire: 1 });
    expect(placedMonsterAt(disarmed, at(1, 1))?.tokens).toEqual([]);
  });
});

describe("withHeroTokens", () => {
  it("gives a hero at most one starting token", () => {
    // Arrange
    const level = aLevel({ heroes: [aPlacedHero("Fighter", at(2, 2))] });
    const edits = editsFor(1);

    // Act
    const once = withHeroTokens(level, edits, at(2, 2), "sword", 1);
    const twice = once && withHeroTokens(once, edits, at(2, 2), "shield", 1);

    // Assert
    expect(once).toBeDefined();
    expect(twice).toBeUndefined();
  });
});
