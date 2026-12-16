---
name: icon-draft
description: Draft, compare and install an SVG icon (action, token or unit) for the daily puzzle - generate 3 variants in the house style, preview them at real size, pick one with the user, wire it in. Use when the user asks for an icon, gives an icon idea ("bull with speed lines", "angled sword"), asks to tweak an existing icon, or invokes /icon-draft.
---

# Icon Draft

## House style

Read the neighbouring icons in `src/assets/<actions|tokens|units>/` first and match them.

- `viewBox="-55 -55 110 110"`, flat fills, outline `#1c1f23`, stroke 5-7, `stroke-linejoin="round"`.
- Palette: steel `#7d8a99` / `#b5c0cc`, sword red `#d64545`, yellow `#f2c53d`, blue `#2f7de1`, wood `#8a5a3b`.
  Token colours and shapes live in `src/assets/tokens/*.svg`; reuse the token shape for token-themed icons.
- White accents (speed, swing, impact lines): a dark stroke under a white one (e.g. 12 then 6), or they vanish on the light panel.
- Fill most of the viewBox; action icons render at 44px, so drop thin details.
- No `id`s (no clipPath, gradients, masks): icons render inline many times on one page.
- Unit icons take their fill from CSS (`.hero`); only set a fill when the unit needs its own colour.
- Files are CRLF.

## Loop

1. **Draft** 3 distinct variants per icon (always 3, even for small batches) into `icon-drafts/` (committed, so the round deploys for phone review) (empty it first; a Python script
   writing the SVGs is fine; LF is fine there). Write `icon-drafts/drafts.json` for the review page:
   ```json
   { "title": "Rogue icons", "groups": [
     { "name": "Flank", "kind": "action", "compare": ["actions/charge.svg"],
       "variants": [{ "key": "A", "file": "flankA.svg", "note": "honest weakness", "recommended": true }] } ] }
   ```
   `kind` is `action` | `unit` | `status` | `token` and sets the real-size preview (unit on a tile with the `.hero`
   style, status on the dark board badge). `compare` lists existing neighbours, relative to `src/assets/`.
2. **Self-check**: start the sandbox dev server (visual-check skill), shoot
   `--url http://localhost:3100/icon-drafts/ --slices 700 --scale 2` and read every slice; stop it before presenting.
3. **Fix obvious failures** before showing anything: reads as something else (e.g. a curled horn looked like a snail,
   an ice block like a laptop, a mountain under a cloud like a volcano, dashed lines like a chain), low contrast
   against its background (dark icons vanish on the status badge), clipped at the viewBox edge, visibly smaller than
   its neighbours.
4. **Present** one line per variant with its honest weakness, plus a recommendation, then send the user to
   `http://localhost:3000/icon-drafts/`: they tick picks, comment, press **Copy review** and paste the result back.
5. **Install** the pick:
   - Action: `src/assets/actions/<actionId>.svg`, imported and added to `ACTION_ICONS` in `src/features/puzzle/icons.ts`
     (imports and keys alphabetical).
   - Token: `TOKEN_ICONS`; hero unit: `HERO_ICONS` (keyed by hero class).
6. **Show it in place**: if the action isn't on a hero yet, add a self-targeting stand-in to the class dummy in
   `src/game/heroes.ts` with cost/target/effect rule text taken from `DESIGN.md` (markup: `{token}`, `[[term]]`,
   `[[term|label]]`, `**bold**`).
7. Run `tsc --noEmit` and `eslint src`. Verify with a review round of the installed icons: one group per kind with
   the installed files and their neighbours in `compare` and no variants; the action bar scrolls off a phone screen,
   so it is a poor check. Show the hero on the board with the visual-check skill.
   Then tell the user to refresh the page (their own dev server keeps running; see CLAUDE.local.md).

## Tweaks

For "make X bigger / move the dot / thicker head" edits, change the installed SVG directly, re-shoot the review page
with just the edited icons in `compare`, and read it before reporting. When a request is ambiguous about shape ("thicker", "tall"),
make the smallest literal change, show it, and ask rather than guess twice.
