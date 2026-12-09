---
name: motif-bench
description: Benchmark the Overwatch line motif generator (overwatchLine.ts, motifs.ts, setups.ts) - how many seeds make a plan, whether each plan's real tool is still needed once HP is fitted (and why not when it is droppable), and how many puzzles the 24-plan harvest finds, unpadded and padded. Use after changing how motif plans are built, when asked to "rerun the benchmark" or compare a rule change, or when invoked as /motif-bench.
---

# Motif Bench

Three measurements, comparable with the numbers logged in the Overwatch line sections of `src/game/solver/DECISIONS.md`.
Each uses every core: run them one after another, never side by side or next to other heavy work (it skews the timed harvest).

## Run

1. Real tool, as built (96 seeds, ~4 min on 4 cores):
   `node --import ./scripts/typescript-hooks.mjs .claude/skills/motif-bench/realTool.mts --out <scratchpad>/realtool-<label>.jsonl [--against <earlier .jsonl>] [--seeds 1-96]`
   - Per seed it builds the plan (Fighter, Priest, Rogue; unpadded; a fixed date), fits HP, then drops the real tool. If the
     puzzle still wins, it names why the crossing was safe (`crossing skips the line`, `line Radiance gone`,
     `Goblin blinded`, `crosser carries Darkness`, ...) and the step that made it so (`by the start` = already at the start).
   - Ends with: plans N/96; per real tool `needed X of Y, droppable, broken` (broken = fitting HP broke the board); the
     droppable reasons. `--against` adds the earlier run's summary for the same seeds and the plans lost and gained per tool.
   - Then two problem histograms over every plan attempt (`stage | role | why · top actions`, with `(was N)` under
     `--against`): "Plan attempts ended by" (one per failed attempt; a rollout stage that ran out names its most common
     miss) and "Retried failures" (each failed rollout's stuck step, at the furthest any try got, plus fake spots that
     didn't work). Retried counts come in blocks of 100 when one broken core burns every rollout, so rank fixes by the
     ended table. The problems come from `MotifOptions.report`; the harvest doesn't pass it and pays nothing.
     Retried-only stages: `lift` (a board gift that could not become a hero step, so it stays a gift) and `shortcut` (the
     plan still wins without its real step, named by variant - crosses for nothing, gets across another way, reaches the
     monster beyond from this side - and none of that variant's fixes worked; such plans lose to ones that need it). Role `lifted`
     is a hero step that replaced a gift ("readies ...").
2. Harvest, unpadded (~4 min):
   `npm run puzzle -- motif --seed 1 --tries 24 --count 24 --steps 0 --time 60 > <scratchpad>/harvest-<label>-unpadded.txt 2>&1`
3. Harvest, padded to 8 steps (~4 min): the same with `--steps 8`, into `harvest-<label>-padded.txt`.
   Read `Found N of 24` and the "Failures by reason" table at the end of each.

Chain all three in one Bash call with `run_in_background` and wait for its notification. Never wait with a loop on
`pgrep -f <script>`: the loop's own command line matches, so it never ends.

## Before and after a change

Keep each run's `.jsonl` and harvest files in the scratchpad, labelled, so the next run can use `--against`. If no earlier
run exists in this session and DECISIONS.md may be stale (other solver changes since), measure the current code first. Never
stash, revert or check out the user's work to get a baseline; ask instead.

## Reading the results

- Plans and harvests are random searches: any change flips a few seeds either way, and the 24-plan harvest moves by about 2
  from noise alone. Trust a shift concentrated on one tool (`Plans lost: 9x Fighter Stand Ground`) over a total.
- The motif wants the real tool needed: compare `needed X of Y` per tool, and check that a better rate does not come from
  losing plans for the other tools.
- `crossing skips the line`: the crossing move need not enter the line; a known open problem, not caused by most changes.

## Record

Offer to log the outcome in the matching DECISIONS.md section, in its style: "Plan boards as built (96 seeds): plans N (was
M); Dust Bomb needed X of Y (was ...). 24 plans (seed 1), 60s each, 4 cores: unpadded A/24 (was B), padded to 8 steps C/24
(was D)."
