# Daily Puzzle — Interface

Presentation and interaction decisions. Game mechanics live in `DESIGN.md`.

## Principles

- The board must be readable at a glance on a phone.
- Exact numbers and rules text belong in inspection (long press), not on the board.

## Selection and Actions

- Tapping selects a tile, never a mode: the panel below the board always shows what is on the selected tile.
- Panel sections, separated by rules:
  - Unit: name and its token chips on one line; statuses on the next line.
  - Floor: "Floor" and the tile's token chips on one line; tile statuses on the next line.
  - Actions (no heading): pinned to the bottom of the panel.
- Rows that overflow (chips, statuses, actions) scroll horizontally; the sections above the actions scroll vertically.
- Tap an action or token chip to show its detailed description in place of that row;
  the close button (or tapping the action again) brings the row back.
- Token details read like a manual entry for that token type, not the board state (no count or owner).
  Tokens named in the text show their icon and are tappable, opening that token's entry.
- Selecting an action also shows its valid targets as blue dots; tap a dot to execute.
  Self-targeted actions put the dot on the hero.
- Tap a non-target tile to cancel and select that tile instead; tap the selected tile again to deselect.
- Undo is the safety net for misclicks, so there is no confirmation step.
- Used actions are greyed out.

## Layout

- Header row: title on the left with an Archive button beneath it, Undo and Reset on the right.
- The board has a fixed size (full width, capped); it never resizes.
- The panel takes the remaining height and scrolls when its content is too long.

## Tokens

- Placement tells ownership: tokens on the floor belong to the tile, tokens worn on a unit belong to the unit.
- Each token type has its own colour and its own icon, distinguishable without colour.
- Counts are always shown as numbers, in a monospace font, 80% of the icon's height (digits look heavier than icons).

Tile tokens:

- Thin grid lines separate tiles.
- Tokens stay inside a margin of 6% of the tile; icons are as large as fits, up to a cap.
- Empty tile: large icons, clustered in the centre, in rows of up to 2.
- Tile with a unit: smaller icons in a single row along the bottom edge.
- No tile wash (tinting the tile by its tokens): tried, too intimidating.

Occupied tile zones (trial):

- Top-left: monster HP (red circle, placeholder); unit statuses (planned).
- Top-right: unit tokens.
- Centre: the unit, shrunk to stay clear of both columns.
- Bottom: tile tokens.

Unit tokens:

- Dark pill badges stacked down the unit's top-right, each holding the icon and count.
- Up to 2 badges; with 3 or more token types, a single "?" badge replaces them (details in the panel).

## Level Editor

Desktop-first, at `/editor`, in `npm run dev` only.

- Palette: Select, Erase, the two heroes (one each), preset monsters (fixed HP) and Wall.
  - Placing a hero that is already on the board moves it, keeping its tokens and statuses.
  - Erase (or right-click with any tool) removes the unit first, then the wall or the tile's tokens.
- Selecting a tile shows −/+ counters for its unit's and its own tokens, and status toggles for a hero.
- Play-test toggle runs the real puzzle on the current level; Undo/Reset replay it.
- A level needs a hero and a monster to save, but not to play-test.
- Levels are JSON (`{ date, heroes, monsters, tiles, walls }`): Save/Load use `src/game/puzzles/levels/<date>.json`;
  Copy/Paste JSON moves a level anywhere else. The date does not pick the daily puzzle yet.
