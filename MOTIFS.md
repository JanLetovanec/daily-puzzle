# Motifs

A motif is a recipe for a small part of a puzzle: a few pieces placed relative to each other plus the steps that
exploit them. The motif generator builds a puzzle from 2-3 motifs and lets the existing fill supply the glue between
them. Most motifs can be moved, rotated and mirrored freely.

Each motif lists:

- **Ingredients:** the pieces and how they relate.
- **Demand:** what the solution is forced to do.
- **Tools:** the ways the puzzle can let the player meet the demand; a puzzle hands out one or more.
- **Trap:** the obvious move and why it fails.
- **Plugs:** what the motif needs from the other motifs and what it leaves for them.

## Overwatch line

**Ingredients:**

- A Goblin with at least 1 Arrow, on itself or on its tile.
- A line of Radiance tiles in its sight, starting next to the Goblin in at least one direction, so at least one line of
  sight always has a tile that gets a hero shot.

**Demand:** a hero has to cross the line.

**Tools:**

- Protect: protect whoever crosses (Guard, Stand Ground, Ward).
- Push the Goblin: push it off its tile so it no longer sees the Radiance tiles (Charge, Shield Bash, Pound, Sliding
  Shove). If its Arrows are on its tile, the push also disarms it.
- Disarm: give the Goblin Shields, which cancel its Arrows (Stand Ground next to it puts a Shield on its tile).
- Block: push another unit into the line, between the Goblin and the tile the hero crosses.
- Teleport: Sneak and Shadow Blade skip the tiles in between.

**Trap:** open.

**Plugs:** open.

**Notes from the rules:**

- A teleport still triggers Overwatch on the tile it lands on; it only skips the tiles in between. A Sneak landing tile
  holds Darkness, so it never holds Radiance.
- A hero carrying Radiance is shot on any tile the Goblin sees, not only on the line.

**Open:**

- Ward (or a similar action) able to target monsters, to give the Goblin Shields.
