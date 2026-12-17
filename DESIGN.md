# Daily Puzzle — Design

## Goals

- Daily, hand-crafted tactical puzzle (generated later, maybe).
- Difficult but human-solvable: 10–30 minutes.
- Chess-puzzle feel: many options, only a few sensible lines worth thinking through.
- Difficulty comes from clever combos and interleaving hero actions.
- Unique solution is a nice-to-have, not a requirement.
- High fantasy theme.
- Mobile first, playable on desktop.

## Design Principles

- Fewer, richer, stronger rules. "X happens when Y. Always." No exceptions.
- No two actions do the same job (e.g. Blind must not be a second Frozen).

## Player Experience

- Unlimited retries and undo.
- Targets where the action would slay an ally show red.
- Pass/fail, no score (possibly solve time).
- No share card for now.

## Board

- Grid, 5 columns × 6 rows (may scale later).
- Full information, no randomness.

## Heroes

- Up to 5 heroes, typically 3.
- Classes are flavour and a baseline for designing actions, not fixed kits.
  Each puzzle hands out its own action loadout (e.g. a longsword Fighter differs from a sword-and-shield Fighter).
- Each hero has a set of actions; each action is usable once per turn.
- Any hero may use any of their available actions at any time, one action at a time.
  - Example: Soldier Move → Cleric Bless → Soldier Charge.
- Move is an action. Movement and pushes go one tile at a time; everything (alchemy, reactions, reaction shots)
  resolves after each step before continuing.
- A push stops dead at the first obstacle (unit, wall, edge); no damage.
- Movement is rook-like as a rule of thumb for designing actions. The player chooses the path (tapping 1 tile at a time).
- Resolution after each step: all alchemy → statuses whose token is gone end → all reactions → nothing else.
  - Reactions see the board after alchemy (e.g. Darkness carried onto a Hallowed tile cancels Radiance before it strikes).
  - Reactions have explicit triggers (e.g. "a hero entered a tile in my line").
  - Reactions can trigger further reactions (chain explosions, pushed into an archer's line), resolved in initiative order.
  - Alchemy never triggers reactions.
  - A reaction may instead trigger at the end of an action (after its last step resolves).
- Multiple reactions resolve in monster index order; monsters before heroes.
  Puzzles should be designed so the order does not matter.
- Any unit can be inspected (long press on mobile) for a detailed description, including initiative order.
- Actions may chain simple effects (e.g. Charge = move + attack).
- Heroes have no HP and no facing.
  - Any harm to an unprotected hero fails the puzzle: the hero is slain, no further actions can be taken,
    and the player must undo or reset.
  - Protection comes only from actions (e.g. Guard), never a global rule.
  - Single-target attacks and pushes can target heroes too (e.g. Shadow Blade past a Warded Priest); a hit costs
    a protected hero 1 Shield and slays an unprotected one. Area attacks (Sweep, Zap) only hit monsters.

### Classes

- **Elementalists**: magic; little damage; places tokens; token-based non-damage effects (freeze, burn-down, reveal).
  One class per Element (Pyromancer: Fire; Tempestarius: Storm; Cryophant: Ice; Lithurge: Earth); all share the General Elementalist actions.
- **Rogue**: sneaking, Darkness; high mobility; high damage with the right setup.
- **Ranger**: ranged damage; grants Radiance to tiles.
- **Fighter**: melee; defensive actions; distinct actions per weapon; pushes.
- **Lynxian Marksman**: guns (rapier & flintlock); heavy movement — enemy pushes, side-steps.
- **Priest**: boosts others, support.
- **Commander**: grants movement; mostly gives other heroes actions.
- **Bard**: stronger the more light (Radiance) around.

First set to design: Pyromancer, Rogue, Fighter, Priest.

## Actions

Each action is small and composable; complexity comes from interactions, not ability text.

Actions can:

- Add tokens/statuses to tiles, heroes or monsters.
- Consume tokens to produce an effect.
- Move, push, damage, stun, etc.
- Refresh a used action (e.g. Haste). An action cannot refresh itself unless it pays a cost.

Targeting uses straight lines: rook (orthogonal) or queen (orthogonal + diagonal).

### Vocabulary

- **Cost N**: paid from yourself (tile you stand on first, then your reserve).
- **Cost all X (minimum 1)**: pays every X you have; cannot be used with none.
- **Consume**: taken from the target.
- **Remove**: destroyed with no effect.
- **Visible / in line**: rook's move, until line of sight is broken.
- **Reachable**: in a straight line, and every tile between you and it is free; needs no sight.
- **You have X**: counts X on you and on your tile.
- **Adjacent**: orthogonal (4 tiles).
- **Attack**: any action that deals damage. All damage one action deals is one attack, however many hits: Holy doubles
  every hit and spends its Radiance once, and Retaliate checks once, at the end of the action (so an Ogre pushed away
  by the same action does not strike back).
  Damage with no attacker (e.g. Fire Burst, Nocturnal) is not an attack: Brittle applies; Holy, Flaming Blade and
  Retaliate do not.
- **Connected**: linked through a chain of adjacent tiles holding the named token.
- **Element**: any token of Earth, Ice, Fire or Storm. Bold keyword; each token icon in its details is tappable.
- Attacks and pushes always need a visible target, on top of their other constraints, unless the action says otherwise
  (matters once statuses like Blinded or Invisible exist).

Action verbs are bold in action text; tapping one shows its details. **Gain** and **Put** are bold but have no details.
Tokens in action text show as their icon; tapping one shows the token's details.

- **Move**: go to the target tile one step at a time; everything resolves after each step.
- **Damage** for N: deal N damage to the target. Modifiers apply the attacker's first, then the target's:
  (N + Flaming Blade) × Holy, then + Brittle.
- **Push N**: move the unit N tiles in a straight line, away from you unless the action names a direction. Stops dead
  at the first obstacle; no damage.
- **Teleport**: go straight to the target tile; the tiles in between trigger nothing.

### Elementalists (draft)

General (every Elementalist):

- **Absorb**: take all elemental tokens from every visible tile to yourself (tiles only, not units).
- **Elemental Walk**: move 2; take elemental tokens from the walked tiles to yourself.
- **Magic Missile**: cost 1 elemental token of your choice; put the same element on another visible unit.

Pyromancer (Fire):

- **Kindle**: place Fire on each tile in a line, stopping at the first non-visible tile or the board edge.
- **Spread Fire**: cost 1 Fire; choose a tile with Fire; add 1 Fire to each adjacent tile.
- **Scorch**: cost 1 Fire; choose a visible unit with at least 3 Fire; deal 2 damage; consume all Fire it has.
- **Searing Flame**: choose a visible unit with Fire and Radiance; all Radiance it has becomes Darkness on it;
  it gains Blinded status; deal 1 damage.
- **Blast Off**: cost all Fire (minimum 1); **Move** up to N tiles straight away from an adjacent unit, wall or board
  edge, where N is the Fire paid; stops early at the first obstacle (unit, wall, edge). A Move, so Hasted adds 1 tile.
- **Fireball**: cost 3 Fire; choose a visible tile; deal 1 damage to each monster on it and on the adjacent tiles
  (the adjacent tiles need not be visible).
- **Steam**: cost 1 Fire; choose a tile with Ice; all its Ice becomes Darkness; tile gains **Fog** status.
- **Fan the Flames**: cost 1 Storm; choose a visible tile; double the Fire on it and on the unit on it.

Tempestarius (Storm):

- General Elementalist actions: Absorb, Elemental Walk, Magic Missile.
- **Tailwind**: cost 1 Storm; a visible hero (yourself included) gains the Storm paid (on the hero, not its tile) and
  **Hasted** status (Haste without the refresh).
- **Closed Circuit**: choose a tile with Earth in line with you and another tile in line with you in a different
  direction (neither needs to be visible; units don't block the lines, walls do); put 1 Storm on your tile and on each
  tile between you and each chosen tile (not on the chosen tiles). The two lines may meet at an angle: an L through
  your tile.
- **Strong Wind**: cost 1 Storm; choose a visible unit; **Push 1** in a direction you choose.
- **Electrocute**: cost 1 Storm; choose a visible monster with Ice and Storm (each on it or its tile); it and every
  monster on a tile connected to its tile through Storm lose all the Swords and Arrows they have (on them and their
  tiles) and gain **Electrocuted** status.
- **Teleport**: **Teleport** to a free tile connected to your tile through Storm (need not be visible).
- **Storm Cloud**: cost 1 Storm; choose a visible tile with Darkness on it or on its unit; put 1 Ice and 1 Storm on
  the tile.
- **Overcharge**: cost 1 Storm and 1 Fire; choose a visible hero (yourself included) with at least 3 Storm (on it or
  its tile); remove all Storm from it and its tile; it **Damages** each monster on the 8 surrounding tiles for 1; put
  1 Storm on each of those 8 tiles. If any monster dies during this action (Electrocuted spread and Fire Bursts
  included), the player picks 1 of that hero's used actions to refresh; Overcharge itself qualifies, as it pays a cost.
  - The damage is the target hero's attack: their Holy or Flaming Blade applies, and Retaliate strikes them.
  - Shares Sweep's footprint and damage; kept for now.
  - The Storm ring can have gaps (walls, cancelled Earth), and Teleport needs your own tile connected to it.

Cryophant (Ice):

- General Elementalist actions: Absorb, Elemental Walk, Magic Missile.
- **Scrying**: cost 1 Ice; target yourself, with at least 2 Ice; gain **Scrying** status.
- **Frost Walk**: put 1 Ice on your tile, then **Move** up to 2 and put 1 Ice on each tile you enter. A Move, so
  Hasted adds 1 tile, which gets Ice too.
- **Chill**: choose a visible tile (your own included); put 1 Ice on it. If it or its unit already has Ice, put 2
  instead and **gain** 1 Ice.
- **Flash Freeze**: cost 2 Ice; choose a visible unit (heroes and yourself included) with at least 3 Ice (on it and
  its tile); it gains **Frozen** status. The target is checked before the cost is paid, so you can freeze yourself
  with 3 Ice and stay Frozen on the 1 left. Usually neutralises a monster; the twist is freezing a hero to carry it
  through danger (e.g. push a Frozen Fighter past Overwatch, thaw it with Fire on the far side).
- **Freeze Ground**: cost 1 Earth and 1 Ice; choose a visible tile with Ice; it and each tile
  connected to it through Ice gain **Slippery** status.
- **Water Stream**: cost all Ice (minimum 1); choose a visible tile with Ice (the source), then a unit adjacent to it
  (heroes and yourself included; it need not be visible); **Push** it N away from the source, where N is the Ice
  paid.
- **Embrittle**: cost 1 Ice; choose a visible monster with Ice (on it or its tile); it gains **Brittle** status.

Lithurge (Earth):

- General Elementalist actions: Absorb, Elemental Walk, Magic Missile.
- **Shape Earth**: cost 1 Earth; choose a visible free tile; put the Earth paid on it; it gains **Wall** status.
- **Root**: cost 1 Earth; choose a visible unit with Earth; it gains **Rooted** status.
  A Rooted Rat takes 1 each time it tries to flee. Pound on a Rooted monster deals 3 (1 from Rooted, then 2 as
  blocked). Pushing a Rooted hero, or pushing a hero into a Rooted unit, harms that hero.
- **Iron Skin**: cost all Earth (minimum 1); choose a visible hero (yourself included); put 1 Earth and N Shields on it,
  where N is the Earth paid; it gains **Rooted** and **Blocking** status. A Shield source for the Fighter; an ally
  becomes an anvil that can take hits. Its Shields cancel the Swords and Arrows it has, and Storm it has cancels the
  Earth (ending Rooted).
- **Excavate**: put 1 Earth on your tile for each adjacent Wall, board wall and board edge (units don't count).
  Up to 2 in a corner, more in a pocket; a Shape Earth beside you pays for itself. Suits a Rooted Lithurge.
- **Stomp**: cost 1 Earth; **Move** up to 1 (you may stay; Rooted, you must); put 1 Earth on each adjacent tile
  (units' tiles and Walls included; board walls hold none); **Push 1** each adjacent unit away from you, all at once as
  one step. Pushed units leave the Earth behind. Adjacent Rooted units are Crushed and units pushed into
  Rooted units take 1, so it can hit several at once; allies are pushed too. The Earth cancels adjacent Storm.
- **Petrify**: cost 1 Earth; choose a visible monster with at least as much Earth as its HP (on it and its tile); it
  dies and its Earth goes to its tile, which gains **Wall** status. A kill without damage: not an attack, so Holy,
  Brittle, Electrocuted and Retaliate don't apply; Fire Burst still does. The statue blocks lines of sight; Absorb
  with Tremor Sense brings its Earth back.
- **Tremor Sense**: cost 1 Earth; target yourself, with at least 2 Earth; gain **Tremor Sense** status.
  With it, Absorb takes the Earth of Walls in your row and column, so they fall and their Earth returns to you.
  Board walls hold no tokens, so they stay.

### Rogue (draft)

#### General

##### Move

**Target:** A free reachable tile up to 2 tiles away.  
**Effect:** **Move** to it.

##### Skulk

**Target:** A free adjacent tile.  
**Effect:** **Move** to it; then, if you have Darkness, you must pay 1 Darkness and refresh Skulk.

##### Sneak

**Cost:** 1 Darkness.  
**Target:** A visible free tile with Darkness.  
**Effect:** **Teleport** to it.

##### Dust Bomb

**Cost:** 1 Earth.  
**Target:** A visible tile.  
**Effect:** **Put** 1 Darkness on it.

##### Blind

**Cost:** All your Darkness (minimum 1).  
**Target:** Another visible unit.  
**Effect:** It **gains** the Darkness paid and **Blinded** status.

##### Backstab

**Cost:** All your Darkness (minimum 1).  
**Target:** An adjacent visible unit.  
**Effect:** **Damage** it for N, where N is the Darkness paid.

##### Flank

**Target:** An adjacent visible unit with a hero on the tile directly beyond it.  
**Effect:** **Damage** it for 3.

### Fighter (draft)

#### General

##### Wind Up

**Target:** Self.  
**Effect:** **Gain** 2 Sword.

##### Move

**Target:** A free reachable tile up to 2 tiles away.  
**Effect:** **Move** to it.

##### Charge

**Target:** A visible, reachable unit at least 2 tiles away.  
**Effect:** **Move** to the tile next to it; **Damage** it for 1, then **Push 1**.

##### Guard

**Target:** Self, with at least 1 Shield.  
**Effect:** **Gain** **Blocking** status.

##### Stand Ground

**Target:** Self, with at least 1 Shield.  
**Effect:** **Put** 1 Shield on each adjacent tile; **gain** **Blocking Area** status.

#### Longsword

##### Sweep

**Cost:** 1 Sword.  
**Target:** All monsters on the 8 surrounding tiles (need not be visible).  
**Effect:** **Damage** them for 1.

#### Sword and shield

##### Shield Bash

**Cost:** All your Shields (minimum 1).  
**Target:** An adjacent visible unit.  
**Effect:** **Push N**, where N is the Shields paid.

#### Token Combos

##### Elemental Blade

**Target:** Self.  
**Effect:** **Gain** Swords equal to your most numerous **Element**. Does not consume it.

##### Smite

**Cost:** 1 Sword.  
**Target:** Self, with at least 1 Radiance.  
**Effect:** **Gain** **Holy** status.

##### Flaming Slash

**Cost:** 1 Fire.  
**Target:** Self, with at least 2 Fire.  
**Effect:** **Gain** **Flaming Blade** status.

##### Shadow Blade

**Cost:** 1 Darkness.  
**Target:** An adjacent visible unit whose tile on the opposite side from you is free.  
**Effect:** **Damage** it for 1, then **Teleport** to the tile on its opposite side.

##### Pound

**Cost:** 1 Earth.  
**Target:** An adjacent visible unit.  
**Effect:** **Push 1**; if the push is blocked, **Damage** it for 2 instead.

##### Sliding Shove

**Cost:** 1 Ice.  
**Target:** An adjacent visible unit.  
**Effect:** **Push 1**; it keeps sliding while it lands on Ice.

##### Zap

**Cost:** 1 Storm.  
**Target:** An adjacent visible tile with Storm.  
**Effect:** **Damage** each monster on a tile connected to it through Storm for 1 (the chain need not be visible).

### Priest (draft)

Every Priest target must be visible; your own tile and yourself count as visible.

General:

- **Move**: move up to 2 tiles diagonally in a straight line (like a bishop).
- **Pray**: gain 2 Radiance.
- **Bless**: choose a visible tile; put 1 Radiance on it and each adjacent tile. A tile holding a unit gives the Radiance to the unit instead.
- **Haste**: cost 1 Radiance; choose a visible hero with Storm and a used action; the player picks 1 of their used actions to refresh;
  they gain Hasted status: each time they **Move** (the keyword, so not teleports or pushes), they then move 1 extra tile in the
  same direction (stops at obstacles, like a push). Removed when they have no Storm.
- **Ward**: cost 1 Radiance; a visible hero with Shields gains Blocking (as Guard).

Combos:

- **Holy Fire**: choose a visible tile with Fire; put 1 Radiance on each tile connected to it through Fire.
- **Blessed Water**: choose a visible tile with Ice and Radiance; consume all its Radiance; remove all statuses from the tile and the unit on it.
  This includes a monster's gimmick, which disarms it for good.
- **Hallowed Ground**: cost 1 Radiance; choose a visible empty tile with Earth; put 3 Radiance on it; it gains Hallowed status
  (the first tile status): whenever a monster enters it, the monster takes damage equal to the Radiance on the tile (after the
  monster's tokens mix with the tile). Removed when the tile has no Radiance.

## Monsters

- Never take a turn; their passive traits and reactions make them puzzle pieces.
  - e.g. explodes on death, shoots along a line when a hero crosses it, armour.
- One gimmick per monster kind, so each feels distinct (an Ogre must not play like a Bat).
- Small integer HP (1–3); each kind has a default, adjustable per placement in a level.
- No facing; direction-like tricks come from tokens.
- A monster reacting against an unprotected hero fails the puzzle.
- Gimmicks are statuses the level gives the monster; most end when their token is gone, so stripping tokens disarms them.
  A monster given a token-ending status must start with that token.

### Roster (draft)

#### Ogre: Retaliate (3 HP)

**Effect:** When an attack damages you and you survive: if the attacker is visible and adjacent, **Cost** 1 Sword; **Damage** it for 1.  
**Ends:** When you have no Swords.

#### Goblin: Overwatch (2 HP)

**Effect:** When a hero becomes spotted by you, or enters a tile while spotted, **Cost** 1 Arrow; **Damage** that
hero for 1. Spotted: visible to you and has Radiance (on itself or its tile). So besides walking into view, a unit
stepping out of the line (or dying), Fog lifting, or a hero gaining Radiance in view all fire it; a hero already
spotted before the action is not shot again unless it enters a tile.  
**Ends:** When you have no Arrows.

#### Imp: Fire Burst (1 HP)

**Effect:** When you die, **Damage** each adjacent unit for 3 (need not be visible).  
**Ends:** When you have no Fire.

#### Rat: Evasive (1 HP)

**Effect:** At the end of a hero's action, if that hero is adjacent, **Move** 1 tile directly away from them
(never sideways; if that tile is blocked, nothing happens).  
**Ends:** Never.

#### Bat: Nocturnal (1 HP)

**Effect:** While you have Darkness, you and your tile are not visible, though you still block lines of sight
(**Tremor Sense** and **Scrying** still see you). Each time
Radiance reaches you or your tile (also by entering a tile), take 3 damage for each Radiance left after alchemy.  
**Ends:** Never.

#### Shaman: Spirit Ward (2 HP)

**Effect:** Other monsters adjacent to you are immune to damage. **Frozen** stops it.  
**Ends:** When you have no Shields.

#### Poison Toad: Spew (1 HP)

**Effect:** At the end of each hero action, each tile without **Dark Ooze** that is adjacent to you or to a Dark Ooze
tile (never a Wall) gains **Dark Ooze** if the tile has Darkness (its own, not its unit's); otherwise **Put** 1 Darkness
on it. So the flood takes two actions per ring, a darkened tile shows where it goes next, and Darkness already on the
board (Dust Bomb, Steam, Fog) floods as soon as the front reaches it. Costs you nothing: left alone, the ooze covers the
board. Radiance pushes it back (Bless cleans a plus; extra Radiance on a tile holds the flood off for a while). Blessed Water on your tile disarms you; the ooze stays.  
**Ends:** Never.

### Backlog

- **Slime**: when damaged and it survives, splits into a 1 HP copy on a free adjacent tile.
- **Wisp**: when a hero gains Radiance in its sight, it teleports next to them.

## Win Condition

All monsters are killed or unable to act (e.g. Stunned, Frozen) at the end of the round.

## Tokens

Tokens are the backbone of the puzzle.

- On a unit: readiness/preparation (e.g. winding up a swing grants a sword token).
- On a tile: the tile is altered to favour actions of that type.
- Tokens are inert: they do nothing on their own, only actions read or consume them.
- Unit tokens move with the unit; tile tokens stay on the tile.
- Tokens stack (units and tiles). An action's strength may scale with the number consumed, or be fixed.
- Tokens persist until consumed or manipulated by an action.
- Each action defines which tokens it reads/consumes and from where (self, target, tile). Tokens have no inherent beneficiary.
- Consuming actions either:
  - cost a fixed amount: taken from the tile you stand on first, then from your own reserve; or
  - use **all** available matching tokens, tile and reserve (no holding back, for now); needs at least 1.
- The same consumption rules apply to monsters (reactions draw from their tile first).
- Tokens are not freely transferable; only specific actions grant tokens to other units (e.g. Bless).
- Monster tokens fuel reactions (e.g. explodes only with a fire token; each reaction shot spends an arrow token).
  Stripping tokens disarms reactions.
- Small vocabulary (4–6 types), each with a clear icon.
- Best combos: one hero places a token, another consumes it.
- Tokens can also be positional state (e.g. a monster's armour depends on a nearby shield token; pushing it away removes the defense).

### Statuses

- Tokens are inert; statuses are active.
- Statuses apply to tiles (terrain, e.g. Steam blocks line of sight) and units (e.g. Stunned).
- All statuses are applied by actions, or given to monsters and tiles by the level. No stacking, no expiry.
- A status may carry a removal condition depending on tokens.
  - e.g. **Frozen**: unit is unable to act. Removed when the unit has no Ice tokens.
- Actions only name the status they apply ("Gain **Blocking** status"); tapping it shows its description.

Defined statuses are written as Effect / Ends:

#### Blocking

**Effect:** Damage to you consumes 1 Shield instead of failing the puzzle.  
**Ends:** When you have no Shields.

#### Blocking Area

**Effect:** As **Blocking**, and heroes on adjacent tiles may consume Shield from their tile instead of failing.  
**Ends:** When you have no Shields or leave your tile (even when pushed).

#### Holy

**Effect:** Your attacks deal double damage (every hit of the attack) and each costs all your Radiance.  
**Ends:** When you have no Radiance.

#### Flaming Blade

**Effect:** Your attacks deal extra damage equal to the Fire the target has (on it and its tile).  
**Ends:** When you have no Fire.

#### Fog

**Effect:** (Tile.) Blocks line of sight both ways: lines stop before the tile, so it and any unit on it are not
visible, and a unit on it sees only its own tile. Units still walk through it. A level may start a tile with Fog and
Darkness.  
**Ends:** When the tile has no Darkness.

#### Blinded

**Effect:** Nothing is visible to you, so you cannot attack or target anything that needs to be visible: Retaliate and
Overwatch do nothing; Fire Burst and Evasive still work. A Blinded hero keeps only actions whose target need not be visible
(moves, Self actions, Sweep). **Tremor Sense** still works.
Does not count as neutralised.  
**Ends:** When you have no Darkness.

#### Electrocuted

**Effect:** Whenever you are damaged, every other unit with Electrocuted takes the same damage. That shared damage
does not spread again, but damage it causes does (e.g. a Fire Burst from a monster it kills).  
**Ends:** When you have no Storm.

#### Frozen

**Effect:** You cannot act: no actions (heroes) and no reactions (monsters). You are immune to all damage, but
attacks and reactions still target you and pay their costs (e.g. Overwatch spends an Arrow on a Frozen hero).
Counts as neutralised.  
**Ends:** When you have no Ice (on you and your tile).

#### Brittle

**Effect:** Each time you take damage, from any source, you take 1 more (after the attacker's modifiers).  
**Ends:** When you have no Ice (on you and your tile).

#### Wall

**Effect:** (Tile.) Acts exactly like a board wall: units cannot enter it, pushes stop before it, and lines of sight
stop before it, so it and its tokens are not visible.  
**Ends:** When the tile has no Earth (e.g. Storm cancels it).

#### Rooted

**Effect:** A hero cannot use actions that **Move** or **Teleport** them (Stomp can still stay in place). When anything
else would move you (a push, a Rat fleeing), you stay and take 1 damage; a push on you is blocked. A unit that would
enter your tile (pushed, sliding, or a Hasted extra step) takes 1 damage (you take none). Both are attacks by whoever
pushed (by the mover, for its own Move), so their Holy and Flaming Blade apply and Retaliate strikes them. The damage happens as the push is tried, before anything the action does when blocked
(e.g. Pound's 2).  
**Ends:** When you have no Earth (on you and your tile).

#### Slippery

**Effect:** (Tile.) Whenever a unit **Moves** into it (the keyword, so not pushes or teleports), it then moves 1 extra
tile in the same direction (stops at obstacles, like a push). Like Hasted, that tile is free and the Move continues
afterwards. If the extra tile is Slippery too, it slides again. Resolves as a reaction, after monster reactions.  
**Ends:** When the tile has no Ice.

#### Scrying

**Effect:** Every tile with Ice on it or on its unit is visible to you, wherever it is and even in Fog (also when
you stand in Fog); anything that needs a visible target can target it. One-way: what others see is unchanged.
**Blinded** overrides it. Adjacent and Reachable still count from your own tile.  
**Ends:** When you have no Ice (on you and your tile).

#### Dark Ooze

**Effect:** (Tile.) When a hero enters you, it takes 1 damage. A hero already standing here when the ooze
arrives is unharmed.  
**Ends:** When the tile has no Darkness.

#### Tremor Sense

**Effect:** Every tile in your row and column, and any unit on it, is visible to you; nothing blocks these lines
(units, Walls, board walls, Fog). **Blinded** does not affect it.  
**Ends:** When you have no Earth (on you and your tile).

### Alchemy

Token types:

- Elemental: Earth, Ice, Fire, Storm
- Physical: Sword, Arrow, Shield
- Abstract: Radiance, Darkness

A puzzle uses only a subset of the vocabulary.

Opposing tokens cancel each other out:

- Automatically, the moment they end up together.
- 1:1 (3 Fire + 2 Ice → 1 Fire).
- Unit tokens and tile tokens cancel each other too (a unit's tokens cancel with the tile it stands on).
- A token arriving where both the tile and its unit hold an opposite cancels the tile's first (like costs).
- Priority when ambiguous: Shield cancels Arrows first, then Swords ("shields stop arrows").
- An action placing several tokens places them one at a time, in the order its text lists them.
- Alchemy happens whenever the situation changes: a token is introduced to a unit or tile, or a unit enters a tile.
- Shield conflicts with Sword/Arrow everywhere (stance). A sword-and-shield fighter swaps between them via actions
  (e.g. "turn all Swords into Shields").
- Shield is fragile (two opposites) — accepted.

Pairs:

- Fire ↔ Ice
- Earth ↔ Storm
- Sword ↔ Shield
- Arrow ↔ Shield
- Radiance ↔ Darkness

## Authoring Guidelines

- Avoid decoy actions; ideally the solution uses every action.
- Do not over-equip heroes with refresh effects.
- Keep the sensible first moves few.
- Boards start after alchemy: no opposing tokens together on a tile, a unit, or a unit and its tile. A monster whose
  gimmick token would cancel out just starts without its gimmick.

## Open Questions

- Fighter Shield source: since Brace was removed, only Iron Skin (Lithurge) and puzzle setup create Shields.
- Do units/walls block line targeting?
- Other Elementalists: one class per Element, or pair non-opposed Elements (e.g. Ice + Earth)?
- Terrain (pits, hazards) in v1? Terrain = tile statuses. Walls exist: permanent, they act exactly like the board edge.
- Token vocabulary.
- Later: statuses ending on non-token conditions (e.g. "next attack").
- Later: Provoke and boxing monsters in as neutralisation.
- Later: special days / challenge rule twists.
- Shaman: no action puts Swords or Arrows on a monster or tile, so Spirit Ward is only beaten by killing the Shaman,
  pushing monsters out of its aura, or Blessed Water. Stand Ground's Shield tiles can refuel it.
- Rooted: the damage from trying to move it costs no Earth, so it is unlimited while Rooted lasts; revisit if too strong.
- Later (special mechanics): tokens with innate effects (e.g. fire tile burns whoever enters).
- Later (special mechanics): derived statuses (true while a token condition holds, e.g. Lit while it has Radiance).

## Rejected Options

Shield vs Sword+Arrow ambiguity (which attack token a Shield cancels):

- Player chooses: extra tap on mobile, adds non-combo branching.
- Oldest first (ordered stack): player must track arrival order.
- One Shield cancels one of each: breaks 1:1, surprising.
- Strict pairs only: loses arrows eroding armour.
- Tokens remember their source: hidden state.

Unit/tile alchemy breaking cover:

- Alchemy only on token placement, not movement: kills push-into-tile combos.
- Shield exempt from unit↔tile alchemy: an exception to remember.

Elementalist actions:

- First pass (Frost, Freeze, Transmute, Displace, Tremor, Flare): not combo-y enough.
- Cauterize (remove Ice from a hero): alchemy already makes Fire clear Ice.
- Combust (spread a unit's Fire to adjacent tiles): overlaps Spread Fire.
- Heat Swap (swap with a visible unit with Fire): teleport swap; Intercede was cut.
- Fire Shield (Fire into Shields on a hero): cut.
- Stoke (Earth on your tile into Fire): plain converter.
- Beacon (Fire into Radiance on a tile): the Priest already makes Radiance.
- Smother (a tile's Fire into Darkness): Steam and Dust Bomb already place Darkness.
- Burn Down (remove all tokens from a Fire tile and its unit): same job as Blessed Water.
- Conduct (Storm on each tile connected through Ice): cut; nothing places Ice, and it's Holy Fire's shape.
- Thunderclap (strip Swords and Arrows from units connected through Storm): cut; Blessed Water and Blind already disarm.
- Arc (Storm on each tile from you to a visible unit, and on it): became Closed Circuit.
- Magnetize (pull a unit with Sword, Arrow or Shield): reflavoured into Strong Wind.
- Gust (move all tokens on a visible tile 1 further away): cut for now; token movement is worth revisiting.

Storm Elementalist names (Tempestarius picked: the medieval word for storm-raising weather wizards):

- Stormcaller: generic fantasy.
- Electromancer: modern feel; names electricity, not Storm.
- Aeromancer: reads as air; undersells the lightning.
- Aerothurge: pseudo-Greek (true form Aerurge); Aero undersells the lightning.
- Conductor: pun; not obviously magic.

Ice Elementalist names (Cryophant picked: "frost-revealer", after hierophant; promises a mystic, trick-based kit):

- Cryomancer, Hydromancer: reuse the -mancer suffix; Hydro names water, not Ice.
- Glaciarius: invented Latin; none of Tempestarius's real lore.
- Chalazophylax (Cleonae's real hail-watchers): too long and opaque for a phone label.
- Cryophylax: invented; "phylax" is opaque and echoes prophylaxis.
- Frostwarden, Rimewarden: generic fantasy.
- Cryarch: a ruler's title; reads like a boss.
- Cryomage: bland.

Earth Elementalist names (Lithurge picked: "stone-worker", after thaumaturge; a fourth naming scheme, short, fits walls):

- Geomancer, Terramancer: reuse the -mancer suffix; real geomancy is divination, not earth-shaping.
- Lapidarius: real Latin (stonecutter; medieval lapidaries on stones' powers) but reads as a craftsman; repeats -arius.
- Terrarius: invented Latin like Glaciarius; repeats -arius; one letter from terrarium.
- Lithophant, Terraphant: reuse Cryophant's -phant; Terraphant reads as an elephant joke.
- Tellurian: reads as an adjective or "earthling"; echoes tellurium.
- Terrasmith: generic fantasy compound.

Lithurge actions:

- Rampart: renamed Shape Earth; any visible free tile instead of adjacent.
- Quarry (take 2 Earth from an adjacent wall, board walls included): plain gainer.
- Stone Passage (teleport through an adjacent wall): a third teleport beside Teleport and Sneak.
- Landslide (slide an adjacent Wall 1, pushing the unit in front): moving a tile status is a new rule.
- Earth source alternatives (Excavate picked; unlike Quarry it scales with position): Ground (a visible tile's Storm
  becomes Earth; a converter needing a partner), Fault Line (Earth on each tile in a line to a wall; near Kindle).
  Rubble went with Shatter.
- Shatter (Topple: an adjacent Wall's Earth falls on the unit beyond, damaging it for that much; Shrapnel: 1 damage
  to monsters around a Wall; Rubble: a Wall crumbles into 1 Earth on each adjacent tile): cut.
- Petrify alternatives (Statue picked, kept the name Petrify; Frozen already owns "cannot act"): Living Wall (a hero
  cannot act and blocks lines of sight; Frozen on monsters, near Flash Freeze's carry trick), Token Lock (a unit's
  tokens cannot be spent, removed or cancelled; abstract, and breaks "alchemy always").
- Root vs Pound, other rulings: Pound decides first, no push so Rooted adds nothing (Root gives Pound no more than a
  wall); cut Pound's blocked clause (Pound becomes an adjacent Strong Wind); Pound puts its Earth on the target and
  pushes (the Fighter loses a damage option).

Cryophant actions:

- Condense (a tile's Darkness into Ice, ending Fog): cut.
- Shatter (consume a Frozen monster's Ice, damage it for that much): cut; Shatter fits the Lithurge better.
- Rime Snare (tile status: a unit entering it with Ice gains Frozen): cut.
- Water Gate (teleport a visible hero with Ice to a visible free tile with Ice): overlaps Tempestarius Teleport.
- Names for Embrittle: Frostbite (hints damage over time), Fracture (echoes cut Shatter, implies damage),
  Cold Snap (says nothing about vulnerability), Hairline (too subtle on a phone).

Rogue actions:

- Shroud (Darkness on your tile and adjacent): plain placer.
- Steal (take all of one token type from adjacent unit): cut.
- Gather Shadows (take all visible Darkness): duplicate of Absorb.
- Blind as neutralisation: duplicate of Frozen.

Fighter actions:

- Guard v1 (Shield on adjacent hero): depends on undefined protection.
- Global rule "harm consumes 1 Shield": extra rule; protection is an action instead.
- Brace (turn all your Swords into Shields): removed for now.
- Draw (Shields back to Swords): reverse of Brace; dropped with it.
- Charge usable as a plain move: Move is the versatile option; Charge must commit.
- Slide (Rogue: movement continues over Ice): second movement extender; became Sliding Shove.
- Ground Slam alternatives (Pound picked as the only distinct one):
  - Shockwave (push each adjacent monster 1): up to four simultaneous pushes; push-only, overlaps Charge.
  - Earthshatter (consume tile Earth, damage around it): second area damage beside Sweep.
  - Fault Line (1 damage to monsters on Earth in a line): ranged for a melee class; heavy Earth setup.
  - Stagger (stun while tile has Earth): same job as Frozen.

Monsters:

- Facing: dropped; token trickery covers it.
- Imp Fire Burst scaling with consumed Fire: flat 3 damage instead.
- Rat fleeing after each step: a plain Move next to it would always fail; it flees at the end of the action instead.
- Ogre Stoneskin (attacks deal 1 less while it has Earth): pure wall, same job as Retaliate.
- Imp Blink (swap with a surviving attack's attacker): hard to read.
- Juggernaut (Blocking: each hit costs a Shield instead of HP): cut; armour, close to Ogre Stoneskin.
- Mirror Knight (first attack each action hits the attacker instead): cut.
- Toad Spew flooding a ring every action: a wipe rather than a clock, and a Blessed tile re-flooded in the same action.
- Dark Ooze forming at 2 Darkness: a flooded tile would need 2 Radiance to clear; Spew turns a darkened tile instead.
- Spew counting the unit's Darkness: a Rogue carrying Darkness would flood its own tile at once.

Tokens:

- Speed: no action used it once Haste ran on Storm.

Priest actions:

- Channel (move tokens of one type between heroes): generic; bypasses setup.
- Intercede (swap places with a visible hero): cut.
- Dispel (remove a status): Blessed Water covers it.
- Shove (push adjacent 1, continues over Ice): cut; Charge covers pushing.
