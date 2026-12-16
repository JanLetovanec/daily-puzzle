<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Visual checks

After UI changes, check them in a real browser instead of guessing:

1. Start `npm run dev:sandbox` in the background (port 3100, own build folder, so a local `npm run dev` keeps running).
2. Run `npm run screenshot -- --url http://localhost:3100/play/ --out <path> [--click <selector>]... [--device "iPhone 13"] [--element <selector>] [--scale 2]`.
   - Captures the visible viewport by default (`--full-page` for the whole page, `--slices <px>` for the whole page cut
     into `<out>-0.png`, `<out>-1.png`... of that CSS height, so long pages stay readable); default device is Galaxy S10
     (custom preset in the script).
   - `/play/` is the puzzle, `/` the menu page; `--scenario <name>` opens `/play/?scenario=<name>`.
   - Board tiles are clickable via `rect[data-column="2"][data-row="3"]`; buttons via `button:has-text("Move")`.
3. Read the image.
