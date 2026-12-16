---
name: design-kit
description: Design or revise a hero class's action kit (or a monster set) for the daily tactical puzzle, checking each action against DESIGN.md and recording outcomes there. Use when the user says "let's do <class>", drops action ideas or notes for a class, asks for more actions/combos, or invokes /design-kit.
---

# Design Kit

Collaborative loop for building action kits in `DESIGN.md`. The user decides; you generate, check and record.

## Ground first

Read `DESIGN.md` before proposing anything: Design Principles, Vocabulary, Tokens, Alchemy, Statuses,
existing class drafts and Rejected Options. Never re-propose a rejected option unless the user reopens it.

## The loop

1. **Propose** 5-7 candidates when the user starts a class without notes; otherwise go straight to reviewing their notes.
   Each candidate: name, one-sentence text, honest weakness.
2. **User cuts and adds.** Respect gradations ("probably cut" is still a cut unless they say otherwise).
3. **Review** every surviving or new action against the checklist below. Flag only real issues.
4. **Ask** only the questions whose answers change the action text. Number them.
5. **Record** after every user reply that settles something (see Recording).

## Checklist per action

- **One sentence**, using DESIGN.md vocabulary: Cost N (yourself, tile first then reserve), Consume (from target),
  Remove, Visible / in line (rook until line of sight breaks), Adjacent (orthogonal 4), Attack (any damage),
  Connected (chain of adjacent tiles with the token).
- **Tokens**: which it reads/places/consumes and from where. Tokens are inert; only actions and reactions read them.
  Token names: Earth, Ice, Fire, Storm, Sword, Arrow, Shield, Radiance, Darkness (translate "air", "shadow", etc.).
- **Alchemy fallout**: does placing/moving tokens cancel opposites (Fire/Ice, Earth/Storm, Sword+Arrow/Shield,
  Radiance/Darkness) on the unit or its tile in a way that helps or hurts allies?
- **Statuses**: no stacking, no expiry; removal must be token-based ("Removed when ... has no X").
  A status needing it on creation (e.g. Blocking needs Shields) must require it in targeting.
- **Duplicate job**: does another action (any class) already do this job? Flag it; "no two actions do the same job".
- **Rules exceptions**: does it break a settled rule (e.g. self-refresh without cost, movement not stepwise)? Flag it
  and offer a fix that keeps the rule, plus the option to change the rule.
- **Resolution**: per step, all reactions then all alchemy. Entry-triggered statuses resolve as reactions.
  Pushes stop dead at the first obstacle, no damage. Teleports skip intermediate tiles.
- **Combos**: name the concrete cross-hero combo it enables (one hero places, another consumes).
  Note dependencies on undesigned actions (e.g. needs Storm placement).
- **Neutralisation**: only Killed or unable to act (Stunned, Frozen) wins; say whether a status counts.

## Recording

Edit `DESIGN.md` with a Python script reading/writing `newline=""` and `\r\n` literals (the file is CRLF),
asserting each replaced anchor occurs once.

- Settled actions go in `### <Class> (draft)` under Actions, grouped as the user groups them (General, weapon, Combos).
- Cuts go in Rejected Options under `<Class> actions:` with a short reason. Use the user's reason when given.
- Rule changes go in their section (Heroes, Actions, Vocabulary, Statuses); remove answered Open Questions,
  add new deferred ones.

## Placeholder icons

When coding a class, every new action, status and unit icon starts as a placeholder: an SVG in the house
`viewBox="-55 -55 110 110"` holding only the white (`#ffffff`) first letter of its name with a dark `#1c1f23` outline.
Real icons come later through the icon-draft skill.

## Test board

Once the class is coded, build a dev scenario in `src/game/puzzles/scenarios.ts` (test factory) where every one of its
actions, and those of any partner class the kit leans on, is ready from the first move:

- Generous token reserves; spend-all costs (e.g. Blast Off) get noted as "use last".
- A target for each action within sight (units and walls cut lines), and opposites kept apart (a hero's Storm on an
  Earth tile cancels).
- Verify with a scratchpad script printing `actionAvailability` for each hero's actions, run via
  `NODE_ENV=development node --import ./scripts/typescript-hooks.mjs <script>.mts` (absolute imports need `.ts`);
  adjust the board until all are `ready`.
- Shoot it with the visual-check skill, then give the user the `/play/?scenario=<name>` link and a table of what each piece
  is for, plus any traps (e.g. a Fire Burst next to a hero). It need not be solvable.

## Reply style

Servo-skull flavour, brief. Lead with what was recorded, then issues as short bullets, then numbered questions.
End by proposing the next step (next class, missing elements, or the paper test puzzle).
