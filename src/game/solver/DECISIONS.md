# Puzzle tooling decisions

## Sequences

- Generated sequences have no directions by default (`--directions` adds random ones). Directions only constrain which
  boards fit; the player never sees them and the kit check ignores them. Same hit rate at 5-6 steps, found 5-8x faster.
- From 4 steps on, only the step check runs ("dropping any step must lose"); the exhaustive "no win without this action"
  search is for 1-3 steps. It would not fit in time for long puzzles.
- A sequence first picks its party (2026-12-02): 2 or 3 heroes, equally likely, from `--heroes` (all by default),
  always including the heroes of a `--must` step. Each party hero gets one step, the rest are picked from the party's
  actions, and padding uses only the sequence's heroes (also `fill --pad` without `--heroes`). Before this, ten steps
  out of every action nearly always used every hero. Some parties fail the generator checks more often: of 1000
  ten-step sequences over all three heroes, 533 use all three, 265 Fighter + Rogue, 158 Fighter + Priest and 44
  Priest + Rogue (only Backstab and Flank can finish, and neither can push after Hallowed Ground).
- Priest steps come paired (2026-12-02): a generated Pray, Bless or Holy Fire is followed by a step that uses Radiance,
  Hallowed Ground by a push, and Haste by a repeat of an earlier step: Smite when Smite comes before it (Smite, Haste,
  Smite again uses more of the Priest's kit), else any. The partner replaces a later random step, so the length stays.
  Only generation pairs; padding and swaps while filling leave it to the board.
- Haste does not name what it refreshes: while filling, it refreshes an action a later step (before the next Haste)
  repeats, if there is one. Before, a random refresh often left the repeat "already used".
- Within the party, steps are picked from all actions alike, so puzzles lean Fighter (14 actions against the Priest's 8).
  An even split per hero (5 + 5 of 10, also when padding) found 0/72: the Priest cannot attack and 7 of its 8 actions
  are support, and five support steps that all matter are too much for the filler. The 15 found without it had 1-4
  Priest steps, mostly 3. Left as is for now; "at least 3 each" is the softer option to try later.
- Deferred: generating "sensible" sequences (producer → consumer chains). Surprising solutions often break exactly those
  assumptions, so random sequences stay for now.

## Boards

- A board starts after alchemy: no opposing tokens together on a tile, on a unit, or between a unit and its tile
  (a level problem, so the editor, `check` and the archive test refuse it). The generator settles every candidate
  board before playing it, so adding Ice to a Fire tile cancels instead of stacking.
- A monster whose gimmick token cancels out simply has no gimmick; a missing gimmick token is no longer a level
  problem. New monsters still get their token, trimming spare tokens never removes a monster's last one, and interest
  only counts monsters that lose their gimmick during play.
- The archive kept 1 of 5 puzzles (2026-12-01). #1, #2, #3 and #5 relied on a clash (e.g. one tile giving the Fighter
  Radiance for Smite and Darkness for Shadow Blade); no cancelling, dropping or moving of the clashing tokens kept
  their solution.

## Command line

- `npm run puzzle` with no command does the harvest: random 10-step sequences, each with a party of 2-3 heroes, 60s
  each, padded, on
  every core (worker threads), archiving every puzzle that passes until it has `--count` (5) of them. `--steps`,
  `--heroes`, `--time` and `--seed` tune it.

## Benchmarking

`npm run puzzle -- bench` compares variants on the same sequences: 4 sets of 10-step sequences, each with a party of
2-3 heroes (seeds 5000, 6000, 7000, 8000), the first 26 of each filled for 60s (fill seed = set seed + index + 1),
padded with each sequence's heroes; a hit is a board that passes `verifySolution` with at least the asked steps. It tables the failures by reason
and by cause ("it cannot pay its Sword", "it has no target at all", ...); `--archive` keeps the hits. 104 sequences
take ~25 minutes on 4 cores. Results so far (2026-11-30): 5/106 at the first harvest, 15/104 with 8, 14/104 with 9-10;
10/104 with the Shadow Blade setup and post-alchemy boards (2026-12-01); 10/104 with 11 and the speed-ups. A single
sequence passes or fails almost at random between runs, so only differences of several hits mean anything.
New baseline with the Rogue, parties and the Rogue setups (2026-12-02; other sequences, so not comparable with the
above; a dev server shared the cores for a few minutes): 30/104 in 22 minutes. By party: Fighter + Rogue 23/39,
all three 7/44, Fighter + Priest 0/16, Priest + Rogue 0/5. Hits use Backstab 27 times, Shadow Blade 23, Flank 14, Skulk 10,
Sneak 9. "Rogue Flank has no target" still leads the failures (22 of 74), mostly with Flank late (step 7-10) in
three-hero or Priest + Rogue sequences: shifting the partner's start breaks its own earlier moves. After it come
steps that cannot pay their Sword (10) or Darkness (7).

## Speed

Profile of 10-step fills (2026-12-01): ~70% goes to repair checks, which replay the line so far for every candidate
fix (and try every candidate when none works); settling boards took 25%.
- Kept: settle only where opposing tokens meet (25% → 7%), and replay with one legality check per step
  (`tryPerformAction`) instead of listing every legal move first. Same 45,000 evaluations: 30.9s → 22.9s.
- Left: cap the fixes a repair tries (changes the search, needs a benchmark); the engine itself
  (`endStatusesWithoutTokens` 15% self, `visibleTiles` ~9%).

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
8. Give a support step a reason before dropping it. When dropping a step still wins:
   - a guarding step (Guard, Ward, Stand Ground, Blessed Water) first tries a threat: a nearby monster turned into, or a
     new one placed as, a Goblin, Imp or Ogre, kept only if the step becomes needed;
   - a support step then gets a step that uses what it makes, inserted after it (Wind Up/Elemental Blade → Sweep,
     Smite; Pray/Bless/Holy Fire → Haste, Ward, Hallowed Ground, Smite, Blessed Water; Stand Ground → Shield users;
     Smite/Flaming Slash → that hero's attacks; Hallowed Ground → a push; Haste → a repeat of an earlier step);
   - only then is it dropped.

   Same 104 ten-step sequences as the 5/106 harvest, 60s each: 15/104 (was 4/104). "Dropping a step still wins" no
   longer shows up as a reason to fail; the rest is a monster harming a hero (34), every monster dying early (30),
   lowering HP breaking the line (13) and Shadow Blade with no target (9). 12 of the 15 use Hallowed Ground.
9. The asked length is a minimum, not an exact length: inserted steps (disarm, defend, attack, a support's user, the
   finisher below) grow the sequence instead of swapping a random step out, up to 3 steps over the asked length.
10. Give the last step something to kill. "Every monster dies before the last step" only appears after HP fitting: the
   last step is a push that deals no damage (Pound with a free tile behind, Shield Bash, Sliding Shove), so the last
   monster now dies earlier. First a board probe: a wall or monster around the last step's target or hero (a blocked
   Pound deals 2). If the climb stalls there, append a finisher: an unused attack, else Haste plus a repeat of an
   earlier attack; the usual repairs then put a monster in its path.

   Same 104 sequences: 14/104 (two of them 11 steps) against 15/104 before; only 3 sequences pass in both runs, so
   this is noise-level. "Dies before the last step" went from 30 to 0, but "Shadow Blade has no target" went from 9 to
   31 (12 of those had Shadow Blade added by reshaping; 19 had it from the start and now get further). Other failures:
   lowering HP breaks the line (19), a monster harms a hero (18), Smite no target (5). Kept: it removes a failure class
   and moves the wall to a single action.
11. Fallbacks for late failures and short Swords.
   - A monster harms a hero: an unused disarming step, else Haste plus a repeat of a used one; if harm comes back, an
     unused blocking step (Guard, Stand Ground, Ward), else Haste plus a repeat. When no step can be added, remove the
     harming monster's gimmick token from the board, so it starts without its gimmick.
   - Lowering HP breaks the line: append Zap (else Haste and Zap again) and lay Storm (around Earth) from the
     zapper's tile through every monster that must outlive its last hit; 2 Storm under the zapper, 1 to pay. HP
     fitting then leaves those monsters exactly 1 HP for the Zap, so no separate "1 HP" step is needed. Inserting an
     attack stays as the fallback. Not done yet: an Imp exploded next to the survivors from a safe tile.
   - A step cannot pay its Sword: insert Wind Up before it, else Haste plus a repeat of Wind Up. Shields: later.
   Same 104 sequences: 10/104 again. 7 of the 10 use Wind Up and 3 end on Haste and Zap again (the Zap finisher).
   Failures (94): "has no target at all" 24 (Shadow Blade 7, Haste 5, Guard 4, Smite 4, Stand Ground 4), cannot pay
   Earth 13 (all Pound), Sword 12 (Sweep 8, Smite 4), Shield 9 (Shield Bash), lowering HP 9, harm 6, Storm 5, Darkness 4,
   Ice 4, already used 5, Fire 2. Counting Guard and Stand Ground (they need a Shield), Haste (Storm) and Smite (Radiance),
   about 66 of the 94 are a hero short of a token, mostly one whose opposite it also uses.

Removed:
- Grow from a solved shorter sub-sequence: stuck solving the 5-step core (0/8 at 10 steps). A random core keeps set-up
  steps (Wind Up, Pray, Haste) without the steps that use them. Growing from the last steps was no better.
- Trying every single spare-token removal when a step can be dropped: no better, slightly worse.
- Dropping without a floor (instead of at most 3 below the asked length): 1/16 either way; one run churned down to 4.

Next:
- Token shortages (to investigate next, 2026-12-02). About 66 of the 94 failures in the latest run (see 11) are a hero
  short of a token: Shield 17 (Shield Bash 9, Guard 4, Stand Ground 4), Earth 13 (all Pound), Sword 12 even with Wind
  Up (Sweep 8, Smite 4), Storm 10 (Zap 5, Haste 5). Find out why the board repairs cannot supply it; suspected: the
  placed token is cancelled by its opposite that another step relies on (Earth and Storm, Sword and Shield), or Wind
  Up's Swords cancel the Fighter's Shields. Also check "it was already used" (5, new): likely a Haste refreshing a
  different action than the repeat after it needs. Shields may get their own "save me" step later.
  Fighter + Priest diagnosis (2026-12-02, 52 ten-step sequences, 60s each): 1 hit. The Priest's steps are not what
  fails; they are rarely dropped (Bless, Pray, Haste always kept). The Fighter's steps fail: no target (Shadow Blade,
  Stand Ground, Smite, Guard), cannot pay, or already used. Every sequence whose commonest failure is "cannot pay"
  also holds a step that uses or makes the opposite token: Pound's Earth against Haste's or Zap's Storm (7 of 7),
  Sword against Guard, Stand Ground, Shield Bash or Ward, Darkness against the Priest's Radiance. Haste is in 44 of
  the 52 final sequences, 22 of them added by the filler's own fixes (a finisher or a disarming step repeated after
  Haste). It needs Storm on the hasted hero and often refreshes a different action than the repeat needs. Sequences
  grew from 10 to 12.3 steps on average.
  With Priest steps paired and Haste refreshing what a later step repeats: 11/52 on the same seeds (the pairing changes
  the sequences); the two changes are not separated. Priest steps in the hits: Haste 7, Hallowed Ground 6, Pray 4,
  Ward 3, Bless 2, Holy Fire 1, Blessed Water 0. "Haste has no target" is now the commonest single failure.
- Shadow Blade (now the commonest failure). It costs Darkness, which the Priest's Radiance (Pray, Bless, Hallowed
  Ground, all common) cancels, and needs a free tile behind the target. Options: (a) cheap: never add Shadow Blade
  when reshaping (covers 12 of 31); (b) a Shadow Blade board setup like the Hallowed Ground one (monster next to the
  Fighter with a free tile behind, Darkness out of the Radiance's reach), the first "board recipe".
  (b) is in: when a climb is stuck on Shadow Blade, it first tries a monster on each aimed tile
  next to the Fighter with a free tile behind (a new one, an existing one moved there, or the one already there) plus
  Darkness if the Fighter has none (1-3 on its tile then, so Radiance it carries in may cancel some, or 1 on the
  Fighter at the start). "Out of reach" is checked by
  replaying the line so far: only boards where Shadow Blade is then legal are tried. Repairs follow if none helps.
  Benchmarked together with post-alchemy boards: 10/104 (was 14/104); 9 of the 10 use Shadow Blade, and "Shadow Blade
  has no target" went from 31 to 18. But "has no target" now leads for other Fighter steps too (Shield Bash 12, Smite
  11, Pound 10, Sweep 10, Zap 8; Smite was 5), while "a monster harms a hero" fell from 18 to 6 and "lowering HP
  breaks the line" from 19 to 5. Likely the post-alchemy rule: the Fighter needs opposing tokens (Sword and Shield,
  Earth and Storm, Radiance and Darkness) that a board can no longer hold side by side. The two changes are not
  separated yet.
  Generalised to the Rogue (2026-12-02): Backstab, Blind and Sneak pay Darkness the same way. Their targets are a
  monster next to the Rogue (Backstab), a monster on a random tile in its sight (Blind), or 1 Darkness on a free tile in
  its sight (Sneak, which now also counts Darkness as a token it needs for repairs). Flank gets a monster next to the
  Rogue plus another hero beyond it: already standing there, or moved at the start by the offset of its own earlier
  steps, as the Hallowed Ground setup does for the Priest. The same replay check applies.
- Per-hero balance, softer than 5 + 5: "at least 3 steps each" (parties give 1 each).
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

## Motif generator (2026-12-03)

`npm run puzzle -- motif`, beside the legacy generator; the design is in MOTIFS.md. Steps can carry a role (only moves
that fit it count when the fill plays them; roled steps are never dropped or swapped), and a motif check rejects boards
whose motif broke.
- Roles plus the fill alone found nothing (0/24 at 30s, 0/40 at 60s): its repairs make a step legal, not make it fit its
  role (aim at the Goblin, cross the line). Moving the stuck step's hero (kept) only moved the failures later.
- Prep steps bound to "the next step cannot play before it and can after": planning got slower and rarer (13/40 plans in
  300s, was 27/40 in 72s). Dropped.
- Kept: build the plan's board by rollouts (place each step's hero, top up its tokens, add a monster when a step has
  nothing to hit), with the real tool's hero placed poised minus one piece; the fill gets that board as `base` and the
  rollout's moves as preferred moves.

24 plans (seed 1), 60s each, 4 cores: unpadded 5/24 (5-7 steps, each found in 2-16s); padded to 8 steps 2/24 (8 and 10
steps). 6 of 24 seeds fail before filling ("no plan fits the party", 4-8s each). After that the failures are late
Darkness payments (Backstab, Blind), a fake Guard or Ward never needed later, and a monster harming a hero.

### Setup trees (2026-12-04)

The single prep link became a tree grown backwards from the real tool (MOTIFS.md, "Setup trees"). Chosen: a tree, not a
chain; pieces are tokens, spots, reach and blockers; up to depth 4, the deepest of 5 working plans wins; only the real
tool must fail at the start.
- Links checked one at a time on the board they were built on: the rollouts got stuck on setup steps (a hero placed
  later blocks an earlier link) and on the crossing (tree heroes far from the line). Kept instead: every new link must
  replay the whole setup, the real tool and everything after it from the new starting board.
- So the steps after the crossing are rolled out on the poised core before the tree grows, and the crossing hero is
  placed ready to cross; without this nearly every stuck rollout was stuck on the kill or the reason step.
- Pieces judged on the starting board: a second branch picked up pieces of the first branch's provider and was
  mislabelled. Kept: judge them on the board at the moment the step plays.
- Tokens tied to a tile: Wind Up "needed" the Fighter's spot (the Sword had to land on that tile), giving false chains
  and no branches. Kept: a token a hero holds is a piece of that hero, wherever it stands.
- Providers' heroes only from where they stood: pushes and moves by another hero almost never fit. Kept: such a hero may
  be moved (unless on a reserved tile), checked by the replay.
- Rats as blockers flee (evasive) and resolve themselves; blockers are 1 HP Imps or Ogres without gimmick tokens.

24 plans (seed 1), 60s each, 4 cores: unpadded 5/24 (setup depths 1, 1, 1, 2, 2; both depth 2 ones branch); padded to
8 steps 0/24. Plans for 16 of 24 seeds (was 18), 1-3s each; setup depths over all plans 9 x 1, 4 x 2, 3 x 3. The
plan boards play as they are; the fill rejects them mostly for unneeded steps (the fake Guard never needed later, the
"targets the hero who crossed" reason never matters for the win, setup moves with another way round) and late
Darkness payments.

### Fakes needed later (2026-12-04)

The fake's later use was appended with no role and was droppable in most plans (as built: Dust Bomb unneeded 12 of
12, Guard 6 of 8). Now a fake that produces a token is bound to another hero's attack that needs it (MOTIFS.md).
- Binding alone rarely fit: the rollouts could not play the binding attack (Shadow Blade needs Darkness and a target,
  and a stuck step got tokens or a monster, never both, at random spots), and the fake's hero, pinned where it clears
  the line, mostly could not see the attacker. Kept: rollouts search hero spots and monsters on a line from the hero,
  with and without tokens; the link is checked inside the rollout loop; a relocation may lead into the fake.
- Kept the fake's link right before the attack, not at the start: tile tokens stay behind when a hero moves.

Plan boards as built (48 seeds): plans 38 (was 33); bound Dust Bombs needed 5 of 5; boards passing the fill's checks
as they are 4 (was 1). Left: Guard unneeded 9 of 12, a monster harming a hero once HP is fitted 7, lowering HP breaking
the sequence 5. 24 plans (seed 1), 60s each, 4 cores: unpadded 6/24 (was 5; 2 of the 3 bound Dust Bombs passed),
padded to 8 steps 2/24 (was 0). Plans for 19 of 24 seeds (was 16), 4-6s each (was 1-3s).

### Protecting fakes needed later (2026-12-04)

Guard (and Ward) bound to an attack on a Fire Imp that dies on that hit and would burn the attacker (MOTIFS.md). Not
the Ogre: the fill fits HP so the last hit kills, and a dying Ogre does not strike back.
- The first bound Guards all failed once HP was fitted, but not because of Guard: the rollout's random monsters came
  with gimmick tokens (an Imp with Fire, 3 HP), and fitting their HP made them die earlier and burn a hero. Rollout
  monsters are now plain; "a monster harms a hero" went from 12 of 38 plan boards to 0.

Plan boards as built (48 seeds): plans 35; boards passing the fill's checks as they are 6 (was 4); bound Guards needed
2 of 2, bound Dust Bombs 12 of 12. Still droppable: the real tool in 15 boards, the "targets the hero who crossed"
reason in 9, setup steps in 8, an unbound fake in 6. 24 plans (seed 1), 60s each, 4 cores: unpadded 8/24 (was 6),
padded to 8 steps 4/24 (was 2); both runs had one bound Guard among the puzzles.

### Real tool droppable (2026-12-07)

Dropping the real tool (96 seeds, as built): Kill was never droppable (its damage is needed through fitted HP); Blind
9 of 10, Stand Ground 8 of 11 and Dust Bomb 7 of 12 were. Push, LoS-blocking and Protect never formed a plan. Two
causes, about evenly split:
- The crosser carried Darkness (13 of 24): the rollout gave it 2 for a later Shadow Blade or Backstab; one cancelled
  the line tile's Radiance on entry, so the Goblin never fired, and one paid the attack. 1 would not do: with Blind
  or Stand Ground the line keeps its Radiance, so the crossing eats a Darkness in the real solution too. Kept: that
  Darkness goes on the tile where the hero spends it, the crosser never gets Darkness on itself, and a rollout whose
  crosser holds Darkness at the crossing is rejected.
- The crossing skips the line (11 of 24): without roles the crossing move need not enter the line, as nothing forces
  it (the "targets the hero who crossed" reason, a "beyond" monster reachable from this side). Not fixed yet.

After the Darkness rule (96 seeds): Stand Ground needed 11 of 13 (was 3 of 11), Blind 4 of 11 with 3 boards broken
by fitted HP (was 1 of 10), Dust Bomb 3 of 6; the 9 still droppable all skip the line but one. But seeds with no plan
went from 25 to 36, so the harvest dropped: 24 plans (seed 1), 60s each, 4 cores: unpadded 5/24 (was 8, from 12
plans instead of 17), padded to 8 steps 0/24 (was 4).

Why the rule costs plans (40 seeds; keeping Darkness off the crosser alone takes plans from 29 to 23, the crossing
check adds nothing; 9 seeds lost a plan, 3 gained one):
- 4 were bad plans the rule should remove (Darkness was the way across, or the crossing skipped the line).
- The rule is stricter than the idea behind it ("carry only what you spend, or find it on the tile where you spend
  it"). It forbids carrying any Darkness, which also kills plans where Dust Bomb clears the line tile and the crosser
  carries 1 Darkness over for a later Shadow Blade: Dust Bomb is needed there (seed 25).
- The tile option cannot help when the Darkness is spent on a line tile (a Skulk onto the line, then Backstab):
  Darkness there would cancel the line at the start (seeds 5, 12; before the rule they carried 3: one cancelled the
  Radiance, one paid Skulk's repeat, one paid Backstab; the real tool was a kill, so still needed).
- The rest is seed noise: each seed is a random search, and a few flip either way.
- "Fewer Darkness" cannot be set as an amount: the rollout tops up 1, and when the line eats it, tries 2.

Next (not done): replace "the crosser holds no Darkness at the crossing" with "the crossing eats no Darkness" (the
crosser holds as much before as after the crossing move), keep the tile top-ups. Optionally reject a plan whose real
tool can be dropped (the fill's own check, run once per candidate plan), which also catches the crossing skipping the
line.

### Crossing rule per real tool (2026-12-08)

"The crosser holds no Darkness at the crossing" is replaced by a rule per real tool, checked inside the rollout loop:
a step whose move breaks it is rejected at once, so the rollout tries that step's next candidate (the token on the
tile instead of the hero).
- Dust Bomb on the line: the crossing eats none of the crosser's Darkness (as much after the crossing move as before).
  It may carry Darkness over the cleared tile for later.
- Every other tool (Blind, Stand Ground, the kills): the crossing eats none of the line's Radiance. The real tool
  already makes the crossing safe, so Darkness needed later goes on the tile where it is spent.
- Checking the rule only on the finished rollout cost plans (48 of 96, was 60): a rollout that broke it was thrown
  away whole instead of trying a tile top-up for that one step.

Plan boards as built (96 seeds): plans 66 (was 60); droppable because the crosser carries Darkness 0; Blind 17 plans,
7 needed. 24 plans (seed 1), 60s each, 4 cores: unpadded 5/24 (was 5), padded to 8 steps 1/24 (was 0).

Then two fixes:
- The Priest never crosses: it has no attack for a monster beyond the line, and only the Priest has Bless, Haste and
  Ward to target the crosser, so a third of all attempts died at once.
- The plan's last rollout check fits HP to the rollout's moves: 11 of the 66 boards broke once HP was fitted (a fake
  Blind's target that nothing damages is removed; a fake push after the kill, whose Goblin then dies first).

Plan boards as built (96 seeds): plans 59 (was 66, 11 of them broken); real tool needed in 50 (was 45), broken 0;
droppable 9 (8 skip the line). 24 plans (seed 1), 60s each, 4 cores: unpadded 10/24 (was 5), padded to 8 steps 5/24
(was 1), in 2.5 min (was 3.9).

Why attempts fail (96 seeds, 19k attempts, 1 in 200 makes a plan; no plan for 37 seeds):
- 44%, the real tool cannot be poised (not looked into yet).
- 31%, all 100 core rollouts fail. Heroes placed before the rollouts (fake, real, crosser) stay where they were put,
  checked against the starting board only; a rollout only adds tokens, plain monsters and heroes not yet placed,
  plays one random fitting move per candidate board, and restarts from the first step when a step finds none.
  Most often stuck: the crossing after Dust Bomb (it clears a random line tile, the crosser's only way across enters
  the other one, Overwatch fires); Shadow Blade on a pushed Goblin; Flank on the monster beyond (needs a hero behind
  it); the Priest's Haste or Ward on the crosser.
- 24%, no fake can be poised. All in two-hero parties with the Priest whose other hero holds the real tool, so the fake
  must be the Priest's: Blessed Water needs Ice on the Goblin's tile (never there) and Ward needs the crosser, who is
  not on the board yet; neither was poised once in 12k tries. Also never poised: the LoS-blocking pushes (nothing to
  push into the line), Flank, Zap, and Charge as a push.
- The freed Priest-crosser attempts mostly die there, so they did not add plans.

Not done: the crossing skipping the line; the real tool that cannot be poised.

### Problems named, fixes picked per problem (2026-12-09)

Every way a plan attempt ends is named (stage, step, why) and reported through `MotifOptions.report`; the motif bench
prints them as histograms. The harvest passes no report and pays nothing. Fixes are then picked by the problem:
- Board fixes (`remedies.ts`), in up to two rounds (Ward: pay its Radiance, then bring in a crosser holding a Shield),
  used in the rollouts and when placing the fake, the real tool and the crosser. A step that cannot pay gets the token on
  or under its hero; one with no target or no fitting move gets the tokens its action needs on a tile or a hero, a party
  hero brought in holding them, a plain monster beside or in reach of it, or a hero moved. Placing tries spots near the
  motif first.
- Hero steps over board fixes: a core rollout's board gifts become provider steps ("readies ...") where a hero can
  supply them; a stuck core step gets a lead-in (its hero relocates, or an ally pushes); links allow chains of two
  lead-ins.
- The crosser's follow-up is checked after the tool acts, with one lead-in allowed. Checked at the start, a hero that
  both uses the tool and crosses never fit: Blind needs the Goblin's row or column, and from there no Move reaches the
  line.
- Shortcuts are named once a plan is built, and that variant's fixes are tried in order, each re-rolling the plan:
  crosses for nothing (needed later: a crosser attack on a monster beyond the line, then walls, then the crosser's start
  moved), reaches the monster beyond from this side (walls, then that monster moved beyond), gets across another way
  (walls). Walls are uncapped. Plans that need the real step beat deeper ones that do not.
- A teleport (Sneak, Shadow Blade) crosses only when it lands on the line: Overwatch fires on the tiles a hero enters,
  and a teleport enters only its landing tile. The plan's Bless on the crosser may reach it by spill but must not add
  Radiance to the line. That is plan intent only: a player may Bless anywhere, so it cannot make crossing needed.

The 59 plans above were measured before "any relocation can be used to cross"; this code's parent measured plans 43,
real tool needed in 34, droppable 9 (all skip the line); unpadded 3/24 in 2.8 min, padded to 8 steps 0/24 in 3.6 min.
Board fixes, hero steps and lead-ins: plans 79, needed 70, droppable 8; unpadded 5/24, padded to 8 steps 4/24, both
5.7 min (more plans reach the fill and use its full minute). The 8 droppable: crosses for nothing 4 (the reason was
Bless, which a player casts anywhere; the crosser stops short of the line or steps back, onto tiles its real route
uses), the only go-around was on the real route 2, Sneak jumped the line 2.

Shortcut variants (96 seeds): plans 83 (was 79), real tool needed in 82 (was 70), droppable 1; bench 3.6 min (was 4.1).
Ten final plans were fixed, all crossing for nothing: walls 5, needed later 3, the crosser's start moved 2. No plan
got across another way or reached the monster beyond from this side. Harvest not re-run.

Why attempts fail now (96 seeds, 18.7k attempts; no plan for 13 seeds):
- 41%, the real tool cannot be placed: mostly the pushes as an LoS blocker or a kill (a unit beside the line with the
  pusher right behind it), and combinations no fix can make, such as Blind spending all the Rogue's Darkness before a
  Sneak crossing that needs it.
- 17%, the core crossing has no fitting move (Charge, Sneak, Skulk). 15%, the reason step (Flank needs a hero behind
  its monster; Haste and Ward on the crosser). 10%, no fake can be placed. 8%, the kill.
