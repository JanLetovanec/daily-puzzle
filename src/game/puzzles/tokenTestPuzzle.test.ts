import { describe, expect, it } from "vitest";
import { allPositions } from "../board";
import { allUnits, tokensOnTile, unitAt } from "../puzzle";
import { OPPOSING_PAIRS, countOf } from "../tokens";
import { tokenTestPuzzle } from "./tokenTestPuzzle";

describe("tokenTestPuzzle", () => {
  it("starts with no opposing tokens left to cancel", () => {
    // Arrange
    const places = allPositions().map((position) => [
      ...tokensOnTile(tokenTestPuzzle, position),
      ...(unitAt(tokenTestPuzzle, position)?.tokens ?? []),
    ]);

    // Act
    const unsettled = places.filter((tokens) =>
      OPPOSING_PAIRS.some(([first, second]) => countOf(tokens, first) > 0 && countOf(tokens, second) > 0),
    );

    // Assert
    expect(unsettled).toEqual([]);
  });

  it("puts at most one unit on each tile", () => {
    // Arrange
    const units = allUnits(tokenTestPuzzle);

    // Act
    const occupiedTiles = new Set(units.map(({ position }) => `${position.column},${position.row}`));

    // Assert
    expect(occupiedTiles.size).toBe(units.length);
  });
});
