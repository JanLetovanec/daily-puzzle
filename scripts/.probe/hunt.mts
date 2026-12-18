import { readFileSync, appendFileSync } from "node:fs";
import { puzzleFromLevel, levelProblems } from "../../src/game/level";
import { canWin, findWinningLines } from "../../src/game/solver/search";
import { applyMove, describeLine, legalMoves } from "../../src/game/solver/moves";

const [specFile, outFile, seedText = "1", minutesText = "10"] = process.argv.slice(2);
const spec = JSON.parse(readFileSync(specFile, "utf8"));
let seed = Number(seedText);
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const until = Date.now() + Number(minutesText) * 60_000;

type Piece = { column: number; row: number };
const cells: Piece[] = [];
for (let row = 0; row < 6; row++) for (let column = 0; column < 5; column++) cells.push({ column, row });

function shuffle<T>(items: T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const pieceCount = spec.heroes.length + spec.monsters.length + (spec.walls ?? 0) + (spec.tiles?.length ?? 0);

function build(spots: Piece[]) {
  let index = 0;
  const heroes = spec.heroes.map((hero: any) => ({ ...hero, position: spots[index++], statuses: [] }));
  const monsters = spec.monsters.map((monster: any) => ({ ...monster, position: spots[index++] }));
  const walls = Array.from({ length: spec.walls ?? 0 }, () => spots[index++]);
  const tiles = (spec.tiles ?? []).map((tokens: any) => ({ position: spots[index++], tokens }));
  return { date: "2026-12-20", heroes, monsters, tiles, walls, fog: [] };
}

const kit = spec.heroes.flatMap((hero: any, heroIndex: number) => hero.actions.map((action: string) => `${heroIndex}:${action}`));

function evaluate(spots: Piece[]) {
  const level = build(spots);
  if (levelProblems(level).length > 0) return undefined;
  const start = puzzleFromLevel(level);
  const { lines, complete } = findWinningLines(start, 300, Date.now() + 1500);
  if (!complete || lines.length === 0) return undefined;
  const heroIds = start.heroes.map((hero) => hero.id);
  const allUse = lines.every((line) => kit.every((entry: string) => {
    const [heroIndex, action] = entry.split(":");
    return line.some((move) => move.heroId === heroIds[Number(heroIndex)] && move.actionId === action);
  }));
  if (!allUse) return undefined;
  let state = start;
  let odds = 0;
  for (const move of lines[0]) {
    const moves = legalMoves(state);
    const good = moves.filter((m) => canWin(applyMove(state, m), Date.now() + 1500) !== false);
    odds += Math.log10(good.length / moves.length);
    state = applyMove(state, move);
  }
  const shortest = Math.min(...lines.map((line) => line.length));
  return { level, odds, lines: lines.length, shortest, line: describeLine(start, lines[0]) };
}

let best: { spots: Piece[]; odds: number } | undefined;
let tries = 0;
while (Date.now() < until) {
  tries++;
  const spots = best && random() < 0.7 ? mutate(best.spots) : shuffle(cells).slice(0, pieceCount);
  const result = evaluate(spots);
  if (!result) continue;
  if (!best || result.odds < best.odds) {
    best = { spots, odds: result.odds };
    appendFileSync(outFile, JSON.stringify({ tries, ...result }) + "\n");
    console.log(`try ${tries}: odds ${result.odds.toFixed(2)} lines ${result.lines} shortest ${result.shortest}`);
  }
}
console.log(`done after ${tries} tries`);

function mutate(spots: Piece[]) {
  const copy = [...spots];
  const changes = 1 + Math.floor(random() * 2);
  for (let c = 0; c < changes; c++) {
    const i = Math.floor(random() * copy.length);
    const free = cells.filter((cell) => !copy.some((spot) => spot.column === cell.column && spot.row === cell.row));
    copy[i] = free[Math.floor(random() * free.length)];
  }
  return copy;
}
