import { describe, expect, it } from "vitest";
import { reviewText, type DraftGroup } from "./draftSheet";

function aGroup(name: string, keys: string[]): DraftGroup {
  return { name, kind: "action", compare: [], variants: keys.map((key) => ({ key, svg: "<svg />" })) };
}

describe("reviewText", () => {
  it("lists each group's picks in variant order with its comments, and unpicked groups as no pick", () => {
    // Arrange
    const sheet = { title: "Rogue icons", groups: [aGroup("Flank", ["A", "B"]), aGroup("Sneak", ["A", "B"])] };
    const reviews = { Flank: { picked: ["B", "A"], notes: { A: " make arrows red ", B: "" }, overall: "bolder" } };

    // Act
    const text = reviewText(sheet, reviews);

    // Assert
    expect(text).toBe("Icon review: Rogue icons\n- Flank: A, B (A: make arrows red; bolder)\n- Sneak: no pick");
  });
});
