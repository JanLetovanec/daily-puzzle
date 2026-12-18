import { readFile } from "node:fs/promises";
import path from "node:path";
import { addDraft } from "../src/features/puzzleDrafts/draftsFile";
import { BOARD_COLUMNS, BOARD_ROWS, type Position } from "../src/game/board";
import { hasWall, heroAt, levelProblems, parseLevel, placedMonsterAt, puzzleFromLevel, type Level } from "../src/game/level";
import { MONSTER_TEMPLATES } from "../src/game/monsters";
import { tokensOnTile } from "../src/game/puzzle";
import { ARCHIVE_LABELS, isArchiveLabel, type ArchiveLabel, type Generator } from "../src/game/puzzles/archive";
import { addToArchive, readArchive } from "../src/game/puzzles/archiveFile";
import { describeDifficulty, difficultyOf } from "../src/game/solver/difficulty";
import { describeInterest } from "../src/game/solver/interest";
import { actionName, describeLine } from "../src/game/solver/moves";
import { verificationReport } from "../src/game/solver/report";
import { findWinningLines } from "../src/game/solver/search";
import { describeSequence, parseSequence, type SequenceStep } from "../src/game/solver/sequence";
import { checkSequence, verifySolution } from "../src/game/solver/verify";
import type { Token } from "../src/game/tokens";

const LEVELS_DIRECTORY = path.join(process.cwd(), "src", "game", "puzzles", "levels");
const FLAGS = new Set(["archive", "draft", "expect-fail"]);
const LINE_SEARCH_MS = 60_000;

const USAGE = `Usage:
  npm run puzzle -- check <date | level.json> "<sequence>" [--time <seconds>] [--archive [--name "<name>"] [--label hard]]
                          [--draft [--approach "<text>"] [--spoilers "<text> | <text>"]]
  npm run puzzle -- check <date | level.json> "<sequence>" --expect-fail
  npm run puzzle -- score <date | level.json> ["<sequence>"] [--time <seconds per move>]
  npm run puzzle -- score archive [--time <seconds per move>]

A sequence is "<hero> <action> [direction]" steps separated by commas,
e.g. "Priest move northwest, Fighter charge north".
--archive adds a puzzle that passes to src/game/puzzles/archive.json, with its solution; --name names it (unnamed puzzles show their number) and --label tags it (hard).
--draft adds a puzzle that passes to puzzle-drafts/drafts.json, shown by the /puzzle-drafts page with how it was made
and its spoilers; delete that file to start a new round. --approach describes how it was made (the level file by
default) and --spoilers adds spoilers, separated by "|".
check --expect-fail passes when no play of the sequence wins (a false line), and says where the closest play breaks.
Kit actions the solution does not use are reported as decoys; they do not fail the check.
score rates how hard a puzzle is: along the sequence (or the first winning line the solver finds), it counts how many
of the legal moves at each step can still win, and adds up log10 of those shares - the odds that random legal moves
win. Lower is harder. It also counts every winning line and how many different sets of moves they use.
Moves whose search runs past --time (3s) count as winning. score archive scores every archived puzzle.`;

type Arguments = { positional: string[]; options: Map<string, string> };

function parseArguments(args: string[]): Arguments {
  const positional: string[] = [];
  const options = new Map<string, string>();
  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (!argument.startsWith("--")) {
      positional.push(argument);
      continue;
    }
    const name = argument.slice(2);
    const value = args[index + 1];
    if (FLAGS.has(name) || value === undefined || value.startsWith("--")) {
      options.set(name, "true");
      continue;
    }
    options.set(name, value);
    index++;
  }
  return { positional, options };
}

function numberOption(options: Map<string, string>, name: string, fallback: number) {
  const text = options.get(name);
  const value = text === undefined ? fallback : Number(text);
  if (!Number.isFinite(value)) {
    throw new Error(`--${name} must be a number, not "${text}".`);
  }
  return value;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function levelPath(reference: string) {
  return reference.endsWith(".json") ? path.resolve(reference) : path.join(LEVELS_DIRECTORY, `${reference}.json`);
}

async function loadLevel(reference: string) {
  return parseLevel(await readFile(levelPath(reference), "utf8"));
}

function tokensText(tokens: Token[]) {
  return tokens.map(({ type, count }) => `${type} ${count}`).join(", ") || "none";
}

function at({ column, row }: Position) {
  return `${column},${row}`;
}

function cellSymbol(level: Level, position: Position) {
  const hero = heroAt(level, position);
  const monster = placedMonsterAt(level, position);
  if (hero) {
    return hero.heroClass[0];
  }
  if (monster) {
    return `${monster.kind[0]}${monster.hp}`;
  }
  if (hasWall(level, position)) {
    return "##";
  }
  return tokensOnTile(level, position).length > 0 ? "+" : ".";
}

function printBoard(level: Level) {
  const columns = Array.from({ length: BOARD_COLUMNS }, (_, column) => column);
  console.log(`\n    ${columns.map((column) => String(column).padEnd(4)).join("")}`);
  for (let row = 0; row < BOARD_ROWS; row++) {
    const cells = columns.map((column) => cellSymbol(level, { column, row }).padEnd(4));
    console.log(`${String(row).padStart(2)}  ${cells.join("")}`);
  }
  console.log();
  for (const hero of level.heroes) {
    const actions = hero.actions.map((id) => actionName(hero, id)).join(", ");
    const statuses = hero.statuses.length > 0 ? `  statuses: ${hero.statuses.join(", ")}` : "";
    console.log(`  ${hero.heroClass} ${at(hero.position)}  actions: ${actions}  tokens: ${tokensText(hero.tokens)}${statuses}`);
  }
  for (const monster of level.monsters) {
    const { name } = MONSTER_TEMPLATES[monster.kind];
    console.log(`  ${name} ${at(monster.position)}  ${monster.hp} HP  tokens: ${tokensText(monster.tokens)}`);
  }
  for (const tile of level.tiles) {
    console.log(`  Tile ${at(tile.position)}  tokens: ${tokensText(tile.tokens)}`);
  }
  if (level.walls.length > 0) {
    console.log(`  Walls ${level.walls.map(at).join("  ")}`);
  }
  console.log();
}

function nameOption(options: Map<string, string>) {
  const name = options.get("name")?.trim();
  return name ? { name } : {};
}

function labelOption(options: Map<string, string>) {
  const label = options.get("label");
  if (label === undefined) {
    return {};
  }
  if (!isArchiveLabel(label)) {
    throw new Error(`--label must be one of ${ARCHIVE_LABELS.join(", ")}, not "${label}".`);
  }
  return { label };
}

type ArchiveTags = { name?: string; label?: ArchiveLabel };

async function archive(level: Level, steps: SequenceStep[], generator: Generator, { name, label }: ArchiveTags) {
  const tags = { ...(name && { name }), addedOn: today(), generator, ...(label && { label }) };
  const entry = { ...tags, solution: describeSequence(steps), level };
  const { puzzle, isNew } = await addToArchive(entry);
  return isNew ? `archived as #${puzzle.id}` : `already archived as #${puzzle.id}`;
}

type Made = { generator: Generator; how: string; interest?: string; spoilers?: string[] };

async function draft(level: Level, steps: SequenceStep[], { generator, how, interest, spoilers = [] }: Made) {
  const approach = `${generator} · ${how}`;
  const key = await addDraft({ approach, interest, spoilers, solution: describeSequence(steps), level });
  return `drafted as #${key}`;
}

async function verifyAndReport(level: Level, steps: SequenceStep[], options: Map<string, string>, made: Made) {
  const verification = verifySolution(level, steps, numberOption(options, "time", 20) * 1000);
  for (const line of verificationReport(verification, steps)) {
    console.log(line);
  }
  console.log(verification.passed ? "\nPASSED" : "\nFAILED");
  if (options.has("archive")) {
    console.log(verification.passed ? `\n${await archive(level, steps, made.generator, { ...nameOption(options), ...labelOption(options) })}.` : "\nNot archived: it did not pass.");
  }
  if (options.has("draft")) {
    const interest = verification.interest && describeInterest(verification.interest);
    console.log(
      verification.passed ? `\n${await draft(level, steps, { interest, ...made })}.` : "\nNot drafted: it did not pass.",
    );
  }
  return verification.passed;
}

async function check({ positional, options }: Arguments) {
  const [reference, ...sequenceWords] = positional;
  if (!reference || sequenceWords.length === 0) {
    throw new Error(USAGE);
  }
  const level = await loadLevel(reference);
  const steps = parseSequence(sequenceWords.join(" "));
  printBoard(level);
  if (options.has("expect-fail")) {
    return expectFailure(level, steps, options);
  }
  const how = options.get("approach") ?? reference;
  const spoilers = options.get("spoilers")?.split("|").map((spoiler) => spoiler.trim());
  return verifyAndReport(level, steps, options, { generator: "Hand-made", how, spoilers });
}

function expectFailure(level: Level, steps: SequenceStep[], options: Map<string, string>) {
  if (options.has("draft") || options.has("archive")) {
    throw new Error("--expect-fail checks a false line; it cannot be drafted or archived.");
  }
  const { start, line, problem } = checkSequence(level, steps);
  const problems = levelProblems(level);
  for (const levelProblem of problems) {
    console.log(`✗ Level: ${levelProblem}`);
  }
  if (line) {
    console.log(`✗ The sequence wins, but it should fail: ${describeLine(start, line)}`);
  } else {
    console.log(`✓ It fails as expected. ${problem}`);
  }
  const passed = !line && problems.length === 0;
  console.log(passed ? "\nPASSED" : "\nFAILED");
  return passed;
}

function winningLine(level: Level, steps: SequenceStep[]) {
  if (steps.length === 0) {
    const [line] = findWinningLines(puzzleFromLevel(level), 1, Date.now() + LINE_SEARCH_MS).lines;
    return { line, problem: "No winning line found." };
  }
  return checkSequence(level, steps);
}

function scoreOf(level: Level, steps: SequenceStep[], options: Map<string, string>) {
  const { line, problem } = winningLine(level, steps);
  if (!line) {
    throw new Error(problem);
  }
  const msPerMove = numberOption(options, "time", 3) * 1000;
  return { line, difficulty: difficultyOf(puzzleFromLevel(level), line, LINE_SEARCH_MS, msPerMove) };
}

async function scoreArchive(options: Map<string, string>) {
  const scores = [];
  for (const { id, solution, level } of await readArchive()) {
    const { difficulty } = scoreOf(level, parseSequence(solution), options);
    console.log(`#${id}  ${difficulty.choices.length} steps  ${difficulty.odds.toFixed(2)}`);
    scores.push({ id, difficulty });
  }
  console.log("\nHardest first:");
  for (const { id, difficulty } of scores.sort((first, second) => first.difficulty.odds - second.difficulty.odds)) {
    console.log(`  #${id}  ${difficulty.odds.toFixed(2)}  ${difficulty.moveSets} sets of moves`);
  }
  return true;
}

async function score({ positional, options }: Arguments) {
  const [reference, ...sequenceWords] = positional;
  if (!reference) {
    throw new Error(USAGE);
  }
  if (reference === "archive") {
    return scoreArchive(options);
  }
  const level = await loadLevel(reference);
  printBoard(level);
  const steps = sequenceWords.length > 0 ? parseSequence(sequenceWords.join(" ")) : [];
  const { line, difficulty } = scoreOf(level, steps, options);
  console.log(`Line: ${describeLine(puzzleFromLevel(level), line)}`);
  for (const text of describeDifficulty(difficulty)) {
    console.log(text);
  }
  return true;
}

const COMMANDS: Record<string, (args: Arguments) => Promise<boolean>> = { check, score };

const givenArguments = process.argv.slice(2);
const [command = "", ...rest] = givenArguments;
const run = COMMANDS[command];
if (!run) {
  console.log(USAGE);
  process.exitCode = 1;
} else {
  try {
    process.exitCode = (await run(parseArguments(rest))) ? 0 : 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
