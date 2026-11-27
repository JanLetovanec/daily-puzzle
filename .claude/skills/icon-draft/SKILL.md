---
name: icon-draft
description: Draft, compare and install an SVG icon (action, token or unit) for the daily puzzle - generate a few variants in the house style, preview them at real size, pick one with the user, wire it in. Use when the user asks for an icon, gives an icon idea ("bull with speed lines", "angled sword"), asks to tweak an existing icon, or invokes /icon-draft.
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

1. **Draft** 2-3 distinct variants into `<scratchpad>/icons/` (a Python script writing the SVGs is fine).
2. **Preview sheet**: an HTML file showing existing neighbours plus the drafts at 44px, then the drafts at ~110px.
   Shoot it without the dev server:
   `node scripts/screenshot.mjs --url file://<sheet>.html --out <sheet>.png --element body --scale 3`
   (apply the browser-library workaround from the user's instructions; `--element` must match one node, e.g. `'div >> nth=0'`).
3. **Read the PNG** and fix obvious failures before showing anything: reads as something else (e.g. a curled horn
   looked like a snail, an ice block like a laptop), low contrast against its background, clipped at the viewBox edge,
   visibly smaller than its neighbours.
4. **Present** one line per variant with its honest weakness, plus a recommendation. The user cannot open scratchpad
   files, so describe the icons in words; offer the dev server for a real look.
5. **Install** the pick:
   - Action: `src/assets/actions/<actionId>.svg`, imported and added to `ACTION_ICONS` in `src/features/puzzle/icons.ts`
     (imports and keys alphabetical).
   - Token: `TOKEN_ICONS`; hero unit: `HERO_ICONS` (keyed by hero class).
6. **Show it in place**: if the action isn't on a hero yet, add a self-targeting stand-in to the class dummy in
   `src/game/heroes.ts` with cost/target/effect rule text taken from `DESIGN.md` (markup: `{token}`, `[[term]]`,
   `[[term|label]]`, `**bold**`).
7. Run `tsc --noEmit` and `eslint src`, then verify in the panel with the visual-check skill (tap the hero, tap the action).

## Tweaks

For "make X bigger / move the dot / thicker head" edits, change the installed SVG directly, re-shoot a small sheet
with just the edited icons, and read it before reporting. When a request is ambiguous about shape ("thicker", "tall"),
make the smallest literal change, show it, and ask rather than guess twice.
