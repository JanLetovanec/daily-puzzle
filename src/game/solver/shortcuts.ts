import { pathTo, samePosition, type Position } from "../board";
import { puzzleFromLevel, settledLevel, type Level } from "../level";
import { setTileTokens } from "../puzzle";
import { freePositions } from "./boardEdits";
import { fitHitPoints } from "./fill";
import { applyMove, type Move } from "./moves";
import { shuffled, type Random } from "./random";
import type { SequenceStep } from "./sequence";
import { lineWithoutStep } from "./verify";

export type ShortcutRules = { reserved: Position[]; isSound: (level: Level) => boolean };

export type Unshortcut = { level: Level; walls: number } | { shortcut: Move[] };

const MAX_WALLS = 3;
const WALL_SPOTS_TRIED = 8;

function isAmong(positions: Position[]) {
  return (position: Position) => positions.some((other) => samePosition(other, position));
}

function touchedTiles(level: Level, line: Move[]) {
  const touched: Position[] = [];
  let state = puzzleFromLevel(level);
  for (const move of line) {
    const from = state.heroes.find(({ id }) => id === move.heroId)?.position;
    state = applyMove(state, move);
    const to = state.heroes.find(({ id }) => id === move.heroId)?.position;
    touched.push(move.target, ...(from ? [from, ...pathTo(from, move.target)] : []), ...(to ? [to] : []));
  }
  return touched.filter((position, index) => touched.findIndex(isAmong([position])) === index);
}

function withWall(level: Level, position: Position): Level {
  return { ...setTileTokens(level, position, []), walls: [...level.walls, position] };
}

export function withoutShortcut(
  random: Random,
  level: Level,
  steps: SequenceStep[],
  line: Move[],
  index: number,
  { reserved, isSound }: ShortcutRules,
): Unshortcut {
  let current = level;
  for (let walls = 0; ; walls++) {
    const fitted = fitHitPoints(settledLevel(current), steps, line);
    const shortcut = typeof fitted === "string" ? undefined : lineWithoutStep(fitted, steps, index);
    if (typeof fitted === "string" || !shortcut) {
      return { level: current, walls };
    }
    const kept = touchedTiles(fitted, line);
    const spots = freePositions(current, touchedTiles(fitted, shortcut)).filter(
      (position) => !isAmong(kept)(position) && !isAmong(reserved)(position),
    );
    const walled =
      walls < MAX_WALLS
        ? shuffled(random, spots)
            .slice(0, WALL_SPOTS_TRIED)
            .map((position) => withWall(current, position))
            .find(isSound)
        : undefined;
    if (!walled) {
      return { shortcut };
    }
    current = walled;
  }
}
