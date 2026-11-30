# Puzzle tooling decisions

## Sequences

- Generated sequences have no directions by default (`--directions` adds random ones). Directions only constrain which
  boards fit; the player never sees them and the kit check ignores them. Same hit rate at 5-6 steps, found 5-8x faster.
- From 4 steps on, only the step check runs ("dropping any step must lose"); the exhaustive "no win without this action"
  search is for 1-3 steps. It would not fit in time for long puzzles.
- Deferred: generating "sensible" sequences (producer → consumer chains). Surprising solutions often break exactly those
  assumptions, so random sequences stay for now.

## Long puzzles (10+ steps)

The hill climb restarted from an empty board 600+ times a minute at 10 steps, each time getting to about step 7.

No limit on monsters (raising it from 3 to 5 changed nothing on its own); random scenery starts with 1-2 and repairs
add more. Monster HP stays at most 3, the game's own cap.

Kept:
1. Keep progress: restart from a few of the best part-solved boards instead of an empty one. Failures move later; on its
   own it found no 10-step board.
2. Swap steps that do not matter: when the whole sequence wins but a step can be dropped, drop it (up to 3 below the
   asked length) and carry on from the same board. Once a shorter sequence is solved, pad it back to the asked length
   with random unused actions (generator checks apply), keeping the solved board, and repeat (up to 6 times, then start
   over). A random sequence often holds a step that cannot matter (Wind Up with nothing after it using Swords), so the
   board decides which steps count. `generate` always pads; `fill --pad` opts in; `--min-steps` accepts a shorter
   solution only when the full length is not found. Dropping alone (10 down to 7): 6/8. Dropping + padding at 10 steps:
   1/8 in 60s, the first 10-step puzzle.
3. Aim board changes at the shortcut: when dropping a step still wins, mutate the tiles that the shorter winning line
   uses and the intended one does not. No measurable gain on its own; kept as it is cheap.
4. Undamaged blockers become walls: HP fitting removes monsters that take no damage (they could never die), which broke
   solutions where such a monster was a blocker (e.g. stopping a Rat from fleeing). If removing them breaks the line,
   walls take their place instead.
5. Insert the missing kind of step (only while padding). When a monster harms a hero: first an action that can disarm it
   (Blessed Water, Stand Ground's Shields cancelling Arrows/Swords, or a push off its gimmick tile), and if harm comes
   back, a defensive one (Guard, Stand Ground, Ward), before the step where the harm happens. When lowering HP still
   breaks the line: an attack. At the asked length a random other step is swapped out. Gives up only when no such
   action is left unused.
6. Swap a step that stays stuck: padding can build sequences no board can solve (Shield Bash costs all your Shields, so
   a Guard straight after it never has one; 99.8% of 23,500 "Guard has no target" cases). After 3 climbs in a row stuck
   on the same step, swap it for a random unused action. Swapping after every stuck climb was too eager (0/16).
7. A push counts as doing something: Pound only damages when its push is blocked, so "every attack must hit" now also
   accepts an attack that moved a monster.

   16 ten-step sequences at 60s: 1/16 with 4 + 5; 2/16 with 4-7. Failures are now spread: a monster harms a hero,
   lowering HP breaks the line, dropping a step still wins (4 each), Zap hits nothing (2).

Removed:
- Grow from a solved shorter sub-sequence: stuck solving the 5-step core (0/8 at 10 steps). A random core keeps set-up
  steps (Wind Up, Pray, Haste) without the steps that use them. Growing from the last steps was no better.
- Trying every single spare-token removal when a step can be dropped: no better, slightly worse.
- Dropping without a floor (instead of at most 3 below the asked length): 1/16 either way; one run churned down to 4.

Next:
- Build the board while playing: tiles stay undecided until a step looks at them, so a step that needs something gets it
  on a tile nothing has seen yet. Needs the engine to report which tiles each step looked at.

Liked, later:
- Board recipes for hard steps (generalising the Hallowed Ground setup) for Haste, Ward, Pound, Sliding Shove.
  Hand-written per action, and leans towards expected setups.

Rejected:
- Stitching two 5-step puzzles side by side: without a strong link it is two puzzles with free ordering, the 5x6 board
  is cramped for two halves, and finding the link is the hard problem again.
- Building backwards from the win: every rule needs a reverse that breaks whenever a rule changes.
- More time or cores alone: only speeds things up linearly; it does not move the wall.
