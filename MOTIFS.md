# Motifs

A motif is a recipe for a small part of a puzzle: a few pieces placed relative to each other that put an obstacle in
the player's way. The motif generator builds a puzzle from 2-3 motifs and lets the existing fill supply the glue between
them. Most motifs can be moved, rotated and mirrored freely.

Each motif lists:

- **Ingredients:** the pieces and how they relate.
- **Obstacle:** what the motif puts in the player's way.
- **Reasons:** what can force the player to face the obstacle. The generator picks one. A reason can be another motif
  or a fake tool's later use, so this is where motifs connect.
- **Tools:** which tools from the catalogue get past the obstacle, and how each applies here.

## Generating from a motif

The generator picks a motif, a reason, and a fake and a real tool from its Tools, then sets up both tools.

A good fake tool:

- Has all its setup on the board and can be used straight away: a Fighter poised to Sweep the Goblin, a Rogue
  ready to Dust Bomb, a Priest with Blessed Water and every token it needs in place.
- Does not work. First way to build: the solution needs that tool later. Later, also:
  - it spends or cancels tokens the solution needs: Shield Bash spends the Shields needed later, Dust Bomb cancels
    the Radiance the Priest needs;
  - it changes the board the solution needs: killing the Goblin frees the Rat's escape route it was blocking.

A puzzle can have several fakes; accidental ones are fine.

A good real tool needs a step before it can be used: the Fighter first gets the Sword for Sweep, someone pushes the
Priest so it sees its target. The longer the prep chain the better: work backwards from the tool, pick a step that
supplies its missing piece, withhold one of that step's own needs, and repeat until a piece can only come from the
board. Each link must fail at the start and work after its prep.

The existing fill builds the setups: the generator hands it the steps and what must be missing at the start.

The steps handed to the fill, in order; padding fills the rest up to the asked length:

1. The real tool's prep chain.
2. The real tool.
3. The step that meets the obstacle (bound, e.g. entering a line tile).
4. The reason's steps.
5. The fake's later use and the motif monster's kill, in either order.

On top of the fill:

- The motif's core (its ingredients, the fake's hero and tokens) goes into the fill's `base`, which it never moves or
  swaps.
- Steps can be bound ("targets the Goblin", "enters a line tile"): only moves that fit count when the fill plays
  the sequence.
- A last evaluation stage rejects a board whose motif broke: an ingredient gone, the fake not usable at the start, the
  real tool usable at the start. A plain reject for now; repairs for it can come later.
- Every motif monster must die: HP fitting removes monsters the solution never damages, and the win needs them dead.
  When the real tool does not kill it, the generator adds a step bound to killing it after the obstacle.

Checks: first get any puzzle out. Checking that the fake fails comes later, and "strongly suggested" is enough
(replays and a bounded search, no proof); sometimes the obvious solution may be the real one.

## Implementation (first version)

`npm run puzzle -- motif` runs it beside the legacy generator (`src/game/solver/motifs.ts`,
`src/game/solver/overwatchLine.ts`). Only the Overwatch line, one motif per puzzle, and only the fake's "needed
later" failure.

How a plan is built:

1. Pick a party, the line, the crossing hero and its move, a reason the party can play, a real tool and a fake tool from
   a different hero.
2. Place the fake's hero poised: a spot and tokens from which the fake clears the line at once (searched on a 1 HP
   Goblin; the final check uses the Goblin's fitted HP). When it is also the crossing hero, it must be able to cross.
3. Place the real tool's hero poised (when it is the crossing hero, it must be able to cross too) and the crossing
   hero ready to cross, then roll out the real tool, the crossing and the steps after it (as in step 5) until they play
   with the line intact and the fake usable, and, when the fake is bound (below), its later use fits.
4. Grow the real tool's setup tree backwards from that board (below).
5. Play the whole planned sequence by rollouts until a board plays it with the line intact, the real tool unusable at
   the start and the fake usable. A step with nothing to do gets its hero placed (searched over spots and tokens), its
   tokens topped up (on the hero at the start, or on the tile it stands on at that step), a monster added on a line
   from its hero, or a monster and tokens. Added monsters are plain (no gimmick token, never a Rat), so fitting their HP
   later cannot set off a gimmick at a new moment. The crossing hero never gets Darkness on itself and must reach the
   crossing without any: Darkness cancels a line tile's Radiance as it steps on, a second real tool nobody planned.
6. Hand that board to the fill as its `base` (so it stays put), the rollout's moves as preferred moves, padded to
   `--steps`.

Each plan tries up to 200 times; the deepest of the first 5 that work wins, or the first to reach the full depth.

Tools generated so far: Kill, Push, Disarm, Blind, Cancel tokens, LoS-blocking, Protect (Guard by the crossing hero,
Ward by anyone); not yet Draw the reaction or Teleport.

Binding the fake's later use (column A of "Fakes needed later", token rows only for now): when the fake produces a
token and another hero has an attack that needs it (Dust Bomb's Darkness for the Fighter's Shadow Blade), that attack
becomes the Goblin's kill (or attacks another monster when the real tool kills). The rollout then takes that token from
the attacker and inserts the fake right before the attack to give it back, as a setup link with the fake as its only
provider. When the fake's hero (pinned where it clears the line) cannot reach, a free Move, Skulk, Sneak, Charge or
Shadow Blade of the fake's hero or the attacker may lead in, bound to "the fake can reach afterwards".

A protecting fake (Guard, or Ward when the token row does not apply) is bound to an attack by a hero it can protect:
that attack attacks another monster, its target becomes a Fire Imp with just enough HP to die on that hit (so its burst
harms the attacker), and the fake is inserted right before it to give the attacker blocking. An Ogre would also do,
but it strikes back only when it survives the hit, which needs a later hit as well; not yet.

Fakes with neither row (Blind, Blessed Water, Stand Ground, pushes) are still appended unbound.

### Setup trees

`src/game/solver/setups.ts`. The board starts as the moment the real tool plays, and each new link steps it back in
time: take away one piece a step needs, then place a provider whose move gives it back. The newest link always plays
first, so the setup plays in the reverse of the order it was built.

- **Pieces** a step can lack, judged on the board at the moment that step plays, and only when the piece is there at
  the start too:
  - a token a hero holds (on it or under it), given by a producer (Wind Up, Pray, Bless, Stand Ground, Dust Bomb);
  - a token on a tile, given the same way;
  - a hero on a tile (its spot, or the ally a step aims at or needs beside it), brought by its own Move, Skulk,
    Sneak, Charge or Shadow Blade, or pushed by another hero;
  - a monster on a tile (a target), pushed there;
  - a free tile on the step's path or target (blocker): a 1 HP Imp or Ogre is put there and an attack kills it.
- A piece counts only when taking it away stops the step. Its provider's role is "the piece is back after this
  move", bound to the tile or hero, never "the next step can play".
- A provider's hero is placed anywhere free, or, when it is already on the board and not on a reserved tile, kept or
  moved; either way it may get the tokens its action needs.
- A link is kept only when, on the new starting board, the real tool cannot play, every piece taken earlier is still
  missing, and the setup, the real tool and every step after it still play forward (bounded search, no harm). So
  links built for different branches cannot break each other.
- Tree: each step withholds 1 piece, or 2 (40%) for a branch. At most depth 4 and 6 setup steps; each action once.
- Only the real tool must fail at the start; an inner link may happen to work there.

Not yet: a hero picking a token up by stepping on it; Haste as a provider (refreshing a used action).

## Motifs

### Overwatch line

**Ingredients:**

- A Goblin with at least 1 Arrow, preferably on its tile; on the Goblin itself when a tool needs that.
- In at least one direction, Radiance on every tile of the Goblin's sight, from next to the Goblin to the edge of the
  board, so there is no way round the line.

**Obstacle:** the line; a hero entering any of its tiles is shot.

**Reasons:**

- A monster beyond the line must die.
- A hero must get into another hero's line of sight.
- Later: a hero must get a token from beyond the line.

**Tools:**

- Protect: whoever crosses.
- Push: the Goblin off its tile, so it no longer sees the line. If its Arrows are on its tile, the push also disarms it.
- Disarm: Shields cancel the Goblin's Arrows; Blessed Water removes Overwatch for good.
- Blind: a Blinded Goblin sees nothing, so Overwatch does nothing.
- Cancel tokens: Darkness cancels the Radiance on a line tile.
- Draw the reaction: a protected hero takes the Goblin's last Arrow, so an unprotected one can cross after.
- LoS-blocking: a unit between the Goblin and the tile the hero crosses.
- Teleport: over the line; Shadow Blade needs a unit standing in it.
- Kill: the Goblin.

**Notes from the rules:**

- A teleport still triggers Overwatch on the tile it lands on; it only skips the tiles in between. A Sneak landing tile
  holds Darkness, so it never holds Radiance.
- A hero carrying Radiance is shot on any tile the Goblin sees, not only on the line.

## Tools

Shared by every motif. A tool is a keyword; the generator turns it into actions from the party through action traits
(`ACTION_TRAITS`, `DISARMING_ACTIONS` in `src/game/solver/feasibility.ts`, with new flags where those miss a keyword).
Whether a tool clears the obstacle is the motif's test, not the keyword's: Sweep deals 1, a Goblin may have 2 HP.

- **Protect:** a hero survives harm (Guard, Stand Ground, Ward).
- **Push:** move a monster (Charge, Shield Bash, Pound, Sliding Shove).
- **Disarm:** strip a monster's gimmick: Shields cancel Arrows and Swords (Stand Ground next to it puts a Shield on its
  tile); Blessed Water removes the gimmick for good.
- **Blind:** a Blinded monster sees nothing (Blind).
- **Cancel tokens:** alchemy with the opposite token, from an action (Dust Bomb) or a unit carrying it onto the tile.
- **Draw the reaction:** a protected hero triggers a monster's reaction and spends its tokens.
- **LoS-blocking:** push a unit into a monster's line of sight.
- **Teleport:** skip the tiles in between (Sneak, Shadow Blade).
- **Kill:** the monster dies before it matters.

## Fakes needed later

The fake's later use is needed only when the win depends on what it supplies. Two ways to build that:

- **A, a later step needs it:** built like a setup, with the fake forced as the provider of that step's piece.
- **B, a small extra obstacle:** the fake is its real tool (a second, small Goblin line or an armed monster; not a
  full motif).

Either way the chain must end in damage to a monster that must die (HP is fitted to the damage dealt), or it is not
needed either. Sampled fakes (21 plans): Dust Bomb 12, Guard 8, Sweep 1; only the Sweep and 2 Guards were needed.

- **Dust Bomb:** Darkness on a tile or unit (costs Earth).
  - A: the Rogue spends it: Backstab (pays all; damage = Darkness paid), Blind (pays all), Shadow Blade (1), Sneak (1,
    and its landing tile must hold Darkness, which Dust Bomb can put there), Skulk again (refreshed while on Darkness).
  - B: Darkness cancels Radiance: a second Goblin line, or a Radiance tile a hero must enter in a Goblin's sight.
- **Guard / Ward:** blocking, so the next harm costs a Shield instead.
  - A: the protected hero later attacks an armed Ogre next to it (Retaliate), kills an armed Imp next to it (Fire
    Burst), or enters a Goblin's sight on a Radiance tile.
  - B: a second Goblin line it must cross; an armed Ogre or Imp it must kill up close.
- **Stand Ground:** a Shield on each adjacent tile; blocking area for its neighbours.
  - A: Shields for Shield Bash (pushes as far as the Shields paid), Guard or a Ward target (needs a Shield); a
    neighbour that later takes harm.
  - B: a Shield cancels an adjacent Arrow (disarms a Goblin) or Sword (disarms an Ogre).
- **Blind:** the target sees nothing until its Darkness is gone (pays all Darkness).
  - A: attack a sighted Ogre without Retaliate; enter a Goblin's sight.
  - B: a second Goblin line; an armed Ogre.
- **Blessed Water:** removes Radiance on an Ice + Radiance tile and clears the statuses there.
  - A: a hero enters that tile in a Goblin's sight; attack the monster standing there once its gimmick is gone.
  - B: an armed Ogre, Imp or Goblin standing on Ice + Radiance.
- **Pushes** (Shield Bash, Sliding Shove, Pound, Charge): a unit moved.
  - A: a monster moved into reach: next to a Sweep or Backstab, between two heroes for Flank, against a wall for
    Pound's 2 damage, onto Hallowed Ground, onto a Storm chain for Zap, onto Fire for Flaming Blade; or an ally pushed
    into an action's line.
  - B: block a second Goblin's sight; push a Goblin off its Arrow tile; corner a Rat so it cannot flee.
- **Attacks** (Sweep, Charge, Shadow Blade, Pound, Zap, Backstab, Flank): damage, and a moved hero for Charge and
  Shadow Blade.
  - A: already needed whenever it hits a monster that must die.
  - B: a second monster only this attack reaches (beyond the line, or where Charge or Shadow Blade lands).
