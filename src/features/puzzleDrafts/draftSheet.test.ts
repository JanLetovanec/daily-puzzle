import { describe, expect, it } from "vitest";
import { aLevel, aPlacedHero, aPlacedMonster, at } from "../../game/testing/testFactory";
import { EMPTY_SHEET, parseDraftSheet, reviewText, withDraft, type PuzzleDraft } from "./draftSheet";

function aDraft(solution = "Fighter Move"): Omit<PuzzleDraft, "key"> {
  const level = aLevel({ heroes: [aPlacedHero("Fighter", at(0, 0))], monsters: [aPlacedMonster("imp", at(2, 0))] });
  return { approach: "Overwatch line motif", spoilers: [], solution, level };
}

describe("withDraft", () => {
  it("keys each draft one past the highest key so far", () => {
    // Arrange
    const sheet = withDraft(withDraft(EMPTY_SHEET, aDraft()), aDraft());

    // Act
    const added = withDraft(sheet, aDraft("Fighter Sweep"));

    // Assert
    expect(added.drafts.map(({ key }) => key)).toEqual(["1", "2", "3"]);
  });
});

describe("parseDraftSheet", () => {
  it("reads drafts back with the default title and no spoilers when those are left out", () => {
    // Arrange
    const { spoilers, ...withoutSpoilers } = { key: "1", ...aDraft() };
    const value = JSON.parse(JSON.stringify({ drafts: [withoutSpoilers] }));

    // Act
    const sheet = parseDraftSheet(value);

    // Assert
    expect(sheet).toEqual({ title: EMPTY_SHEET.title, drafts: [{ ...withoutSpoilers, spoilers }] });
  });

  it("rejects a draft whose solution is not a sequence", () => {
    // Arrange
    const value = { drafts: [{ key: "1", ...aDraft("Fighter Juggle") }] };

    // Act
    const parse = () => parseDraftSheet(value);

    // Assert
    expect(parse).toThrow();
  });
});

describe("reviewText", () => {
  it("lists every draft's verdict and trimmed comment, and drafts left alone as no verdict", () => {
    // Arrange
    const sheet = withDraft(withDraft(EMPTY_SHEET, aDraft()), aDraft());
    const reviews = { "1": { verdict: "bad" as const, comment: " fake tool too obvious " } };

    // Act
    const text = reviewText(sheet, reviews);

    // Assert
    expect(text).toBe("Puzzle review: Puzzle drafts\n- #1: bad (fake tool too obvious)\n- #2: no verdict");
  });
});
