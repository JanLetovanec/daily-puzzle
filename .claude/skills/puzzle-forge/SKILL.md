---
name: puzzle-forge
description: Design daily puzzles by hand - pick a twist, build a 5x6 board around it, prove it with `npm run puzzle -- check`, rate it with `npm run puzzle -- score`, and add only passing boards to the /puzzle-drafts sheet. Use when the user asks for new puzzles/drafts, "make me N puzzles", pastes a /puzzle-drafts review, or invokes /puzzle-forge. Argument - how many puzzles (default 1), optionally a theme or combo to use.
---

# Puzzle Forge

You design the puzzle; the solver judges it. Nothing reaches the drafts sheet unless `check` says PASSED.

## Arguments

- Count: how many passing puzzles to add (default 1).
- Theme / combo: optional override. Otherwise choose freely, steering away from what `puzzle-drafts/LOG.md` already has.

## Ground first

Read before designing: `DESIGN.md` (rules, step resolution, alchemy, reactions), `src/game/heroes.ts` (action ids and
text), `src/game/monsters.ts` (gimmicks), and `puzzle-drafts/LOG.md` (what was made and what the user thought of it).

## Hard rules

- Solved = every monster neutralised (slain or Frozen).
- Board is 5 columns x 6 rows. Walls, Earth walls, fog and any tile status are allowed.
- No clashing tokens anywhere on the starting board (tile, unit, unit vs its tile). `check` refuses them.
- Only boards that `check` PASSES go to the sheet. No near misses, no "almost".

## What makes a good puzzle (preferences, not rules)

- 8-15 actions.
- **Aha moment**: there is an obvious line that fails; the real one is more indirect. Prefer the obvious line failing
  late (step 4+), not at step 1. Several twists are fine.
- **Order is the puzzle**: the right actions are easy to spot, the right sequence is not.
- **Secondary effects**: use an action for what it does on the side - Move to trigger alchemy and clear a token,
  Charge for its push, not its damage.
- **Avoid, don't kill**: blocking line of sight, removing tokens, disarming gimmicks beat raw damage.
- **Rare interactions**: pushing or charging your own heroes to reposition them.
- **Monsters against themselves**: herd a Rat where you need it, blow an Imp up next to other monsters.
- **Threats shape the path**: overwatch lines and reactions fence the board, so movement is a puzzle too.
- **Every piece earns its place**: each unit, token and action is either in the solution or sells the false line.
- **Fair information**: everything needed is visible by inspecting; never rely on reaction order.
- **Trimmed kits**: each hero gets only the actions the solution uses. The false line comes from wrong order or wrong
  targeting; an occasional decoy action is fine, but do not rely on one.

## The loop (per puzzle)

1. **Pick the twist** - from the override or the log's gaps: the false line, the real line, and why the false one
   fails. Write both down as sequences before touching the board.
2. **Build the board** as a level JSON in the scratchpad (same shape as `src/game/puzzles/levels/*.json`:
   `date`, `heroes[{heroClass, position{column,row}, tokens, statuses, actions}]`, `monsters[{kind, position, hp,
   tokens}]`, `tiles[{position, tokens, statuses}]`, `walls`). Columns 0-4, rows 0-5.
3. **Prove the real line**: `timeout 180 npm run puzzle -- check <level.json> "<sequence>"`. Read the failure, fix
   the board (or the line), repeat. Sequence format: `"Priest move northwest, Fighter charge north"`.
   Kit actions the solution does not use show as `· Decoy` and do not fail the check; keep them rare.
4. **Prove the false line fails**: `timeout 180 npm run puzzle -- check <level.json> "<false sequence>" --expect-fail`.
   It PASSES when no play of the sequence wins and says where the closest play breaks; confirm that is the reason
   you intended. If it wins, the twist is broken - change the board, not the reasoning.
5. **Look for shortcuts** (best effort): skim `check`'s other winning lines; block a cheaper, twist-free one if seen.
6. **Score it**: `timeout 300 npm run puzzle -- score <level.json> "<sequence>"`. It counts every winning line and
   their distinct sets of moves (1 = a unique solution up to order), and gives log10 of the odds that random legal moves
   win (lower is harder). `npm run puzzle -- score archive` scores the archive for comparison. When asked for a hard
   puzzle, iterate on the board until the score beats the archive's hardest.
7. **Draft it**: rerun the passing check with `--draft --approach "<title>: <one-line twist>"
   --spoilers "<false line and why it fails> | <the key insight>"`. `check` already prefixes "Hand-made · ".
8. **Log it** (see below), with the score.

A `timeout` (exit 124) proves nothing: treat it as a failure and simplify the board or line.

Give up on a twist after ~6 failed board fixes and pick another; record why in the log.

## The log - `puzzle-drafts/LOG.md`

One entry per drafted puzzle (and per abandoned twist):

```
## <draft key> - <short title>
- Heroes / monsters: ...
- Twist: <false line> fails because ...; real line ...
- Effects used: secondary effects, rare interactions, monster gimmicks turned
- Verdict: <empty until the user reviews>
```

When the user pastes a /puzzle-drafts review, fill in each Verdict (good/bad + their comment). Use bad verdicts to
steer the next round away from what they disliked.

## Moving drafts to the archive

When the user asks to archive drafts, rerun each one's passing check with `--archive --name "<title>"`, the short
title from its approach and log entry (e.g. "Shepherd"); add `--label hard` when it was made as a hard puzzle. Run them
one at a time (they write the same file), then remove them from `puzzle-drafts/drafts.json`.

## Report

Per puzzle: title, heroes, one-line twist (spoiler-light). Then point the user at `/puzzle-drafts`.
