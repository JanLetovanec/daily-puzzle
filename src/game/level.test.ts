import { describe, expect, it } from "vitest";
import {
  changeMonsterHp,
  changeTileTokens,
  changeUnitTokens,
  eraseTopmost,
  heroAt,
  levelJson,
  levelProblems,
  parseLevel,
  placePiece,
  puzzleFromLevel,
  settledLevel,
  toggleHeroAction,
  toggleHeroStatus,
} from "./level";
import { getHero, getUnit, tokensOnTile } from "./puzzle";
import { aLevel, aPlacedHero, aPlacedMonster, aTile, at, counts, fogAt } from "./testing/testFactory";

describe("placePiece", () => {
  it("moves an already placed hero, keeping its tokens and statuses", () => {
    // Arrange
    const level = aLevel({ heroes: [aPlacedHero("Fighter", at(0, 0), { shield: 1 }, ["blocking"])] });

    // Act
    const next = placePiece(level, { kind: "hero", heroClass: "Fighter" }, at(3, 3));

    // Assert
    expect(next.heroes).toEqual([aPlacedHero("Fighter", at(3, 3), { shield: 1 }, ["blocking"])]);
  });

  it("replaces the unit on the tile and keeps the tile's tokens", () => {
    // Arrange
    const level = aLevel({
      monsters: [aPlacedMonster("rat", at(1, 1))],
      tiles: [aTile(at(1, 1), { fire: 2 })],
    });

    // Act
    const next = placePiece(level, { kind: "monster", monsterKind: "ogre" }, at(1, 1));

    // Assert
    expect(next.monsters).toEqual([aPlacedMonster("ogre", at(1, 1))]);
    expect(counts(tokensOnTile(next, at(1, 1)))).toEqual({ fire: 2 });
  });

  it("clears the unit and tile tokens under a new wall", () => {
    // Arrange
    const level = aLevel({
      heroes: [aPlacedHero("Priest", at(2, 2))],
      tiles: [aTile(at(2, 2), { ice: 1 })],
    });

    // Act
    const next = placePiece(level, { kind: "wall" }, at(2, 2));

    // Assert
    expect(next.walls).toEqual([at(2, 2)]);
    expect(next.heroes).toEqual([]);
    expect(next.tiles).toEqual([]);
  });

  it("puts Darkness under new fog on a tile without any, keeping the unit on it", () => {
    // Arrange
    const level = aLevel({ monsters: [aPlacedMonster("rat", at(1, 1))] });

    // Act
    const next = placePiece(level, { kind: "fog" }, at(1, 1));

    // Assert
    expect(next.fog).toEqual([at(1, 1)]);
    expect(next.monsters).toEqual([aPlacedMonster("rat", at(1, 1))]);
    expect(counts(tokensOnTile(next, at(1, 1)))).toEqual({ darkness: 1 });
  });

  it("keeps the Darkness already under new fog", () => {
    // Arrange
    const level = aLevel({ tiles: [aTile(at(1, 1), { darkness: 2 })] });

    // Act
    const next = placePiece(level, { kind: "fog" }, at(1, 1));

    // Assert
    expect(counts(tokensOnTile(next, at(1, 1)))).toEqual({ darkness: 2 });
  });

  it("clears fog under a new wall", () => {
    // Arrange
    const level = aLevel({ fog: [at(2, 2)] });

    // Act
    const next = placePiece(level, { kind: "wall" }, at(2, 2));

    // Assert
    expect(next.fog).toEqual([]);
  });

  it("knocks down a wall to place a unit", () => {
    // Arrange
    const level = aLevel({ walls: [at(2, 2)] });

    // Act
    const next = placePiece(level, { kind: "monster", monsterKind: "rat" }, at(2, 2));

    // Assert
    expect(next.walls).toEqual([]);
    expect(next.monsters).toEqual([aPlacedMonster("rat", at(2, 2))]);
  });
});

describe("eraseTopmost", () => {
  it("removes the unit before the tile's tokens", () => {
    // Arrange
    const level = aLevel({ monsters: [aPlacedMonster("imp", at(0, 1))], tiles: [aTile(at(0, 1), { storm: 1 })] });

    // Act
    const next = eraseTopmost(level, at(0, 1));

    // Assert
    expect(next.monsters).toEqual([]);
    expect(next.tiles).toEqual([aTile(at(0, 1), { storm: 1 })]);
  });

  it("removes fog before the tile's tokens", () => {
    // Arrange
    const level = aLevel({ fog: [at(0, 1)], tiles: [aTile(at(0, 1), { darkness: 1 })] });

    // Act
    const next = eraseTopmost(level, at(0, 1));

    // Assert
    expect(next.fog).toEqual([]);
    expect(next.tiles).toEqual([aTile(at(0, 1), { darkness: 1 })]);
  });

  it("removes the tile's tokens when nothing stands on it", () => {
    // Arrange
    const level = aLevel({ tiles: [aTile(at(0, 1), { storm: 1 })] });

    // Act
    const next = eraseTopmost(level, at(0, 1));

    // Assert
    expect(next.tiles).toEqual([]);
  });
});

describe("token editing", () => {
  it("adds and removes tokens on a unit", () => {
    // Arrange
    const level = aLevel({ heroes: [aPlacedHero("Fighter", at(1, 1), { sword: 1 })] });

    // Act
    const next = changeUnitTokens(changeUnitTokens(level, at(1, 1), "sword", -1), at(1, 1), "fire", 1);

    // Assert
    expect(heroAt(next, at(1, 1))?.tokens).toEqual([{ type: "fire", count: 1 }]);
  });

  it("puts no tokens on a wall", () => {
    // Arrange
    const level = aLevel({ walls: [at(1, 1)] });

    // Act
    const next = changeTileTokens(level, at(1, 1), "earth", 1);

    // Assert
    expect(next.tiles).toEqual([]);
  });
});

describe("changeMonsterHp", () => {
  it("keeps a monster's HP between 1 and 3", () => {
    // Arrange
    const level = aLevel({ monsters: [aPlacedMonster("goblin", at(1, 1), {}, 2)] });

    // Act
    const raised = changeMonsterHp(changeMonsterHp(level, at(1, 1), 1), at(1, 1), 1);
    const lowered = changeMonsterHp(changeMonsterHp(level, at(1, 1), -1), at(1, 1), -1);

    // Assert
    expect(raised.monsters[0].hp).toBe(3);
    expect(lowered.monsters[0].hp).toBe(1);
  });
});

describe("toggleHeroStatus", () => {
  it("adds a missing status and removes a present one", () => {
    // Arrange
    const level = aLevel({ heroes: [aPlacedHero("Fighter", at(1, 1), {}, ["holy"])] });

    // Act
    const next = toggleHeroStatus(toggleHeroStatus(level, at(1, 1), "holy"), at(1, 1), "blocking");

    // Assert
    expect(heroAt(next, at(1, 1))?.statuses).toEqual(["blocking"]);
  });
});

describe("toggleHeroAction", () => {
  it("removes a present action and adds a missing one back in its class order", () => {
    // Arrange
    const level = aLevel({ heroes: [{ ...aPlacedHero("Priest", at(1, 1)), actions: ["diagonalMove", "bless"] }] });

    // Act
    const next = toggleHeroAction(toggleHeroAction(level, at(1, 1), "bless"), at(1, 1), "pray");

    // Assert
    expect(heroAt(next, at(1, 1))?.actions).toEqual(["diagonalMove", "pray"]);
  });
});

describe("levelProblems", () => {
  it("asks for a hero and a monster", () => {
    // Arrange
    const level = aLevel({});

    // Act
    const problems = levelProblems(level);

    // Assert
    expect(problems).toEqual(["Place at least one hero.", "Place at least one monster."]);
  });

  it("refuses opposing tokens that would cancel out at the start, on a tile or between a unit and its tile", () => {
    // Arrange
    const level = aLevel({
      heroes: [aPlacedHero("Fighter", at(0, 0), { shield: 1 })],
      monsters: [aPlacedMonster("rat", at(2, 2))],
      tiles: [aTile(at(0, 0), { sword: 1 }), aTile(at(3, 3), { fire: 2, ice: 1 })],
    });

    // Act
    const problems = levelProblems(level);

    // Assert
    expect(problems).toEqual([
      "Shield and Sword at 0,0 would cancel out at the start.",
      "Fire and Ice at 3,3 would cancel out at the start.",
    ]);
  });

  it("warns about fog without Darkness, which lifts at the start", () => {
    // Arrange
    const level = aLevel({
      heroes: [aPlacedHero("Fighter", at(0, 0))],
      monsters: [aPlacedMonster("rat", at(2, 2))],
      fog: [at(3, 3)],
    });

    // Act
    const problems = levelProblems(level);

    // Assert
    expect(problems).toEqual(["Fog at 3,3 has no Darkness, so it lifts at the start."]);
  });

  it("accepts a monster without the token its gimmick needs", () => {
    // Arrange
    const level = aLevel({
      heroes: [aPlacedHero("Fighter", at(0, 0))],
      monsters: [aPlacedMonster("goblin", at(2, 2))],
    });

    // Act
    const problems = levelProblems(level);

    // Assert
    expect(problems).toEqual([]);
  });

  it("accepts the gimmick's token on the monster's tile or a gimmick needing none", () => {
    // Arrange
    const level = aLevel({
      heroes: [aPlacedHero("Fighter", at(0, 0))],
      monsters: [aPlacedMonster("imp", at(2, 2)), aPlacedMonster("rat", at(3, 3))],
      tiles: [aTile(at(2, 2), { fire: 1 })],
    });

    // Act
    const problems = levelProblems(level);

    // Assert
    expect(problems).toEqual([]);
  });
});

describe("settledLevel", () => {
  it("cancels opposing tokens on a tile, on a unit and between a unit and its tile", () => {
    // Arrange
    const level = aLevel({
      heroes: [aPlacedHero("Fighter", at(0, 0), { radiance: 2, darkness: 1, shield: 1 })],
      tiles: [aTile(at(0, 0), { sword: 2 }), aTile(at(3, 3), { fire: 1, ice: 1 })],
    });

    // Act
    const settled = settledLevel(level);

    // Assert
    expect(counts(heroAt(settled, at(0, 0))?.tokens ?? [])).toEqual({ radiance: 1 });
    expect(counts(tokensOnTile(settled, at(0, 0)))).toEqual({ sword: 1 });
    expect(tokensOnTile(settled, at(3, 3))).toEqual([]);
  });

  it("returns the same board when nothing would cancel out", () => {
    // Arrange
    const level = aLevel({
      heroes: [aPlacedHero("Fighter", at(0, 0), { shield: 1 })],
      tiles: [aTile(at(0, 0), { earth: 1 }), aTile(at(3, 3), { fire: 1 })],
    });

    // Act
    const settled = settledLevel(level);

    // Assert
    expect(settled).toBe(level);
  });
});

describe("puzzleFromLevel", () => {
  it("builds monsters from their template with an id per tile", () => {
    // Arrange
    const level = aLevel({ monsters: [aPlacedMonster("ogre", at(2, 4), { sword: 1 })] });

    // Act
    const puzzle = puzzleFromLevel(level);

    // Assert
    expect(getUnit(puzzle, "ogre-2-4")).toMatchObject({
      name: "Ogre",
      tokens: [{ type: "sword", count: 1 }],
      statuses: ["retaliate"],
    });
  });

  it("ends a gimmick whose token is missing before play starts", () => {
    // Arrange
    const level = aLevel({ monsters: [aPlacedMonster("goblin", at(2, 4))] });

    // Act
    const puzzle = puzzleFromLevel(level);

    // Assert
    expect(getUnit(puzzle, "goblin-2-4").statuses).toEqual([]);
  });

  it("gives fogged tiles with Darkness the Fog status", () => {
    // Arrange
    const level = aLevel({ fog: [at(1, 1)], tiles: [aTile(at(1, 1), { darkness: 1 })] });

    // Act
    const puzzle = puzzleFromLevel(level);

    // Assert
    expect(puzzle.tileStatuses).toEqual([fogAt(at(1, 1))]);
  });

  it("uses the placement's HP over the template's", () => {
    // Arrange
    const level = aLevel({ monsters: [aPlacedMonster("ogre", at(2, 4), {}, 1)] });

    // Act
    const puzzle = puzzleFromLevel(level);

    // Assert
    expect(getUnit(puzzle, "ogre-2-4")).toMatchObject({ hp: 1 });
  });
});

describe("puzzleFromLevel heroes", () => {
  it("gives a hero only the actions the level allows", () => {
    // Arrange
    const level = aLevel({ heroes: [{ ...aPlacedHero("Priest", at(1, 1)), actions: ["pray", "ward"] }] });

    // Act
    const puzzle = puzzleFromLevel(level);

    // Assert
    expect(getHero(puzzle, "priest").actions.map((action) => action.id)).toEqual(["pray", "ward"]);
  });
});

describe("parseLevel", () => {
  it("reads back a level's JSON", () => {
    // Arrange
    const level = aLevel({
      heroes: [aPlacedHero("Priest", at(0, 0), { radiance: 2 }, ["holy"])],
      monsters: [aPlacedMonster("goblin", at(4, 5))],
      tiles: [aTile(at(1, 1), { ice: 3 })],
      walls: [at(2, 2)],
      fog: [at(3, 3)],
    });

    // Act
    const parsed = parseLevel(levelJson(level));

    // Assert
    expect(parsed).toEqual(level);
  });

  it("gives a level saved before fog existed no fog", () => {
    // Arrange
    const json = JSON.stringify({ date: "2026-11-26", heroes: [], monsters: [], tiles: [], walls: [] });

    // Act
    const parsed = parseLevel(json);

    // Assert
    expect(parsed.fog).toEqual([]);
  });

  it("gives a hero saved without an action list all its class's actions", () => {
    // Arrange
    const savedHero = { heroClass: "Fighter", position: at(0, 0), tokens: [], statuses: [] };
    const json = JSON.stringify({ ...aLevel({}), heroes: [savedHero] });

    // Act
    const parsed = parseLevel(json);

    // Assert
    expect(parsed.heroes[0].actions).toEqual(aPlacedHero("Fighter", at(0, 0)).actions);
  });

  it("rejects an action from another class", () => {
    // Arrange
    const json = levelJson(aLevel({ heroes: [{ ...aPlacedHero("Fighter", at(0, 0)), actions: ["pray"] }] }));

    // Act
    const parse = () => parseLevel(json);

    // Assert
    expect(parse).toThrow('unknown Fighter action "pray"');
  });

  it("gives a monster saved without HP its template's HP", () => {
    // Arrange
    const savedMonster = { kind: "goblin", position: at(0, 0), tokens: [] };
    const json = JSON.stringify({ ...aLevel({}), monsters: [savedMonster] });

    // Act
    const parsed = parseLevel(json);

    // Assert
    expect(parsed.monsters[0].hp).toBe(2);
  });

  it("rejects HP above 3", () => {
    // Arrange
    const json = levelJson(aLevel({ monsters: [aPlacedMonster("ogre", at(0, 0), {}, 4)] }));

    // Act
    const parse = () => parseLevel(json);

    // Assert
    expect(parse).toThrow("HP must be a whole number from 1 to 3");
  });

  it("rejects an unknown monster", () => {
    // Arrange
    const json = levelJson(aLevel({ monsters: [{ ...aPlacedMonster("rat", at(0, 0)), kind: "dragon" as "rat" }] }));

    // Act
    const parse = () => parseLevel(json);

    // Assert
    expect(parse).toThrow('unknown monster "dragon"');
  });

  it("rejects two units on one tile", () => {
    // Arrange
    const json = levelJson(
      aLevel({ heroes: [aPlacedHero("Fighter", at(0, 0))], monsters: [aPlacedMonster("rat", at(0, 0))] }),
    );

    // Act
    const parse = () => parseLevel(json);

    // Assert
    expect(parse).toThrow("share a tile");
  });
});
