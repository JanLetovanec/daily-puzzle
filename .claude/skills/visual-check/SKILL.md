---
name: visual-check
description: Check a UI change of the daily puzzle in a real browser - start the dev server, take phone screenshots (optionally after clicks, from a named scenario, or as timed frames of an animation), read them, then stop the server. Use after any visual/UI change or animation change, when asked to screenshot, film or "check how it looks", or when invoked as /visual-check.
---

# Visual Check

## Run

The user's own `npm run dev` on port 3000 stays untouched; this skill runs a separate sandbox server on port 3100.

1. Start `npm run dev:sandbox` with `run_in_background`; keep its task ID.
2. Wait until it answers: `for i in $(seq 60); do curl -s -o /dev/null localhost:3100 && break; sleep 1; done`
3. Take screenshots into the scratchpad directory, chaining several in one command:
   `npm run screenshot -- --url http://localhost:3100/play/ --out <scratchpad>/<name>.png [--device "iPhone 13"] [--click <selector>]... [--element <selector>] [--scale 2] [--slices <px>]`
   - Apply any browser-library workaround from the user's instructions (e.g. `LD_LIBRARY_PATH`) to the same command.
   - Default device is Galaxy S10 (the user's phone; custom preset in the script).
   - Use `--element` + `--scale 2` or `3` to inspect small details (icons, outlines).
   - The daily puzzle lives at `/play/`; `/` is the menu page.
   - `--scenario <name>` starts from a named puzzle (see Scenarios).
   - `--slices <px>` shoots a long page as `<name>-0.png`, `<name>-1.png`... of that CSS height (700 suits a phone);
     a single `--full-page` shot of a long page is scaled down too far to read.
   - Shell setup, in the same command as the shots:
     ```bash
     export LD_LIBRARY_PATH=$PWD/.playwright-libs/lib PLAYWRIGHT_BROWSERS_PATH=$PWD/.playwright-libs/browsers
     T() { echo "rect[data-column=\"$1\"][data-row=\"$2\"]"; }
     set -- --url http://localhost:3100 --scenario priest --click "$(T 2 3)" --click 'button:has-text("Haste")'
     npm run screenshot -- "$@" --out <scratchpad>/a.png
     npm run screenshot -- "$@" --click "$(T 2 1)" --out <scratchpad>/b.png
     ```
     Share click prefixes with `set --` and `"$@"`, never via a string variable: selectors with spaces (`input[aria-label="Pray action"]`) get split.
   - Tokens and statuses fade in after an action; for the settled look shoot `--frames 2 --interval 1500` and read the last frame.
4. Read every image and compare against the intent; fix and re-shoot as needed.
5. Stop the sandbox server with `TaskStop` when done. If it was started without a tracked task, kill it with
   `ps aux | grep "[n]ext dev -p 3100" | awk '{print $2}' | xargs -r kill` (`pkill -f` matches its own shell and exits 144).

## Animations

Film what happens after the last `--click`:

`npm run screenshot -- --out <scratchpad>/<name>.png --click ... --frames 10 --interval 40 [--animations] --element 'svg[role="grid"]' --scale 1`

- Saves `<name>-0.png` ... `<name>-9.png` and logs each frame's real offset (`+Nms`); a screenshot itself takes ~50-90ms, so trust the
  logged offsets, not `--interval`.
- Action steps play every 220ms (`STEP_DURATION_MS`), so step N is on screen from about N x 220ms; pick frames around those times.
- `--animations` lists what is running at each frame: `CSSTransition` = CSS transitions (unit slides), `Animation` =
  `element.animate()` (shake, pop, bump, blink, fades), with the animated properties and current time. Use it when motion is too quick
  or too small to see in frames.
- Keep frames small (`--scale 1`, `--element`) and read only the ones around the moment of interest.

## Scenarios

To film something the default puzzle cannot reach, add a named starting state to `src/game/puzzles/scenarios.ts` (built with the
test factory) and pass `--scenario <name>` (it opens `/play/?scenario=<name>`, also on the deployed site; the menu page lists
them). The app is a static export, so the scenario is read in the browser (`DailyPuzzle.tsx`), not on the
server - do not reach for `searchParams` in `page.tsx`.
Never edit `tokenTestPuzzle.ts` to set up a shot.

## Selectors

- Board tile: `rect[data-column="2"][data-row="3"]` (the Fighter starts at column 2, row 3)
- Whole board: `svg[role="grid"]` - a bare `svg` matches every icon and fails strict mode
- Panel: `section[aria-label="Selected tile"]`
- Token chip: `button[aria-label="1 Shield"]` (count + token name)
- Action or text button: `button:has-text("Move")` - matches any part of the text, case-insensitively (so
  `has-text("Wall")` also hits a button whose description mentions "wall"); `text="Wall"` matches the exact text
- Level editor (`/editor`, desktop): add `--device "Desktop Chrome" --scale 1`

## Gotchas

- Editing `next.config.ts` restarts the dev server; `tsc` may fail on `.next` types until it is back up.
- A page that reloads endlessly (`networkidle` timeout, "[HMR] connected" over and over) after renaming route files or
  changing `pageExtensions`: stop the server, `rm -rf .next/dev`, start it again.
- Turbopack caches loader output: after changing loader options (e.g. SVGR), restart the dev server before trusting a screenshot.
- When something looks wrong, inspect the served markup with `curl -s localhost:3100 | grep -o '<pattern>'` before guessing.
