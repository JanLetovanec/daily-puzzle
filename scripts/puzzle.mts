import { once } from "node:events";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { addDraft } from "../src/features/puzzleDrafts/draftsFile";
import { BOARD_COLUMNS, BOARD_ROWS, type Position } from "../src/game/board";
import { HERO_TEMPLATES, type HeroClass } from "../src/game/heroes";
import {
  emptyLevel,
  hasWall,
  heroAt,
  levelJson,
  levelProblems,
  parseLevel,
  placedMonsterAt,
  type Level,
} from "../src/game/level";
import { MONSTER_TEMPLATES } from "../src/game/monsters";
import { tokensOnTile } from "../src/game/puzzle";
import type { Generator } from "../src/game/puzzles/archive";
import { addToArchive } from "../src/game/puzzles/archiveFile";
import { commonestRejections, fillLevel, fillOptionsFor } from "../src/game/solver/fill";
import { GENERATOR_HERO_CLASSES, generateSequences } from "../src/game/solver/generate";
import { describeInterest, interestOf } from "../src/game/solver/interest";
import { actionName, describeLine } from "../src/game/solver/moves";
import { verificationReport } from "../src/game/solver/report";
import { describeSequence, describeStep, heroesIn, parseSequence, type SequenceStep } from "../src/game/solver/sequence";
import { checkSequence, verifySolution } from "../src/game/solver/verify";
import type { Token } from "../src/game/tokens";
import type { HarvestJob, HarvestResult } from "./harvestWorker.mts";
import type { MotifJob, MotifResult } from "./motifWorker.mts";

const LEVELS_DIRECTORY = path.join(process.cwd(), "src", "game", "puzzles", "levels");
const FLAGS = new Set(["save", "force", "fill", "archive", "draft", "directions", "pad", "expect-fail"]);
const SHOWN_REJECTIONS = 6;
const HARVEST_SEQUENCES = 1000;
const BENCH_SETS = 4;
const BENCH_SEED = 5000;
const BENCH_SEED_STEP = 1000;
const MOTIF_TRIES = 1000;

const USAGE = `Usage:
  npm run puzzle [-- --count <n>] [--steps <n | min-max>] [--heroes Fighter,Priest] [--time <seconds per sequence>]
                 [--seed <n>] [--draft]
  npm run puzzle -- check <date | level.json> "<sequence>" [--time <seconds>] [--archive]
                          [--draft [--approach "<text>"] [--spoilers "<text> | <text>"]]
  npm run puzzle -- check <date | level.json> "<sequence>" --expect-fail
  npm run puzzle -- fill "<sequence>" [--from <date | level.json>] [--date <yyyy-mm-dd>] [--seed <n>]
                         [--pad [--heroes Fighter,Priest]] [--min-steps <n>] [--time <seconds>]
                         [--save] [--force] [--archive] [--draft]
  npm run puzzle -- generate [--steps <n | min-max>] [--must "<steps>"] [--heroes Fighter,Priest] [--count <n>]
                             [--seed <n>] [--directions]
                             [--fill [--time <seconds per sequence>] [--min-steps <n>] [--archive] [--draft]]
  npm run puzzle -- bench [--sequences <n per set>] [--steps <n | min-max>] [--heroes Fighter,Priest]
                          [--time <seconds per sequence>] [--archive] [--draft]
  npm run puzzle -- motif [--count <n>] [--steps <n>] [--heroes Fighter,Priest] [--time <seconds per plan>]
                          [--seed <n>] [--tries <n>] [--archive] [--draft]

A sequence is "<hero> <action> [direction]" steps separated by commas,
e.g. "Priest move northwest, Fighter charge north".
Generated sequences pick a party of 2 or 3 of the --heroes (all by default) first, then give each of them at least
one step; the heroes of a --must step are always in it.
--pad lets the filler reshape the sequence with random actions of the sequence's heroes (or --heroes): it swaps steps
that turn out not to matter and may add up to 3 steps, never ending below the asked length; generate always does,
with the sequence's heroes. --min-steps accepts a shorter solution, down to that many steps, when the full length is not found.
--archive adds every puzzle that passes to src/game/puzzles/archive.json, with its solution and generator.
--draft adds every puzzle that passes to puzzle-drafts/drafts.json, shown by the /puzzle-drafts page
with how it was made and its spoilers; delete that file to start a new round. For check, --approach describes how it
was made (the level file by default) and --spoilers adds spoilers, separated by "|".
check --expect-fail passes when no play of the sequence wins (a false line), and says where the closest play breaks.
Kit actions the solution does not use are reported as decoys; they do not fail the check.
With no command it fills random sequences (10 steps, a party of 2-3 heroes, 60s each) on every core, padding like generate, and
archives every puzzle that passes until it has --count of them (5 by default).
bench fills the same sequences every run, so variants of the filler can be compared: 4 sets (seeds 5000, 6000, 7000,
8000) of --sequences each (26 by default), 10 steps, a party of 2-3 heroes, 60s each, padded, on every core. It then tables
why the sequences without a board failed.
motif builds puzzles from the Overwatch line motif (MOTIFS.md): each plan (seed, seed + 1, ...) picks a party, a real
and a fake tool and a reason to cross, pads its steps to --steps (8), and is filled for --time (60s) on every core until
--count (5) pass or --tries (1000) plans are used. It prints each board; --archive also archives them.`;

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

function randomSeed() {
  return Math.floor(Math.random() * 2 ** 31);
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

async function exists(file: string) {
  return access(file).then(
    () => true,
    () => false,
  );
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

async function archive(level: Level, steps: SequenceStep[], generator: Generator) {
  const entry = { addedOn: today(), generator, solution: describeSequence(steps), level };
  const { puzzle, isNew } = await addToArchive(entry);
  return isNew ? `archived as #${puzzle.id}` : `already archived as #${puzzle.id}`;
}

type Made = { generator: Generator; how: string; interest?: string; spoilers?: string[] };

async function draft(level: Level, steps: SequenceStep[], { generator, how, interest, spoilers = [] }: Made) {
  const approach = `${generator} · ${how}`;
  const key = await addDraft({ approach, interest, spoilers, solution: describeSequence(steps), level });
  return `drafted as #${key}`;
}

function askedSpoilers(asked: SequenceStep[], solved: SequenceStep[]) {
  const text = describeSequence(asked);
  return text === describeSequence(solved) ? [] : [`Asked for: ${text}`];
}

async function verifyAndReport(level: Level, steps: SequenceStep[], options: Map<string, string>, made: Made) {
  const verification = verifySolution(level, steps, numberOption(options, "time", 20) * 1000);
  for (const line of verificationReport(verification, steps)) {
    console.log(line);
  }
  console.log(verification.passed ? "\nPASSED" : "\nFAILED");
  if (options.has("archive")) {
    console.log(verification.passed ? `\n${await archive(level, steps, made.generator)}.` : "\nNot archived: it did not pass.");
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

async function save(level: Level, force: boolean) {
  const file = levelPath(level.date);
  if (!force && (await exists(file))) {
    throw new Error(`${path.relative(process.cwd(), file)} already exists; add --force to overwrite it.`);
  }
  await mkdir(LEVELS_DIRECTORY, { recursive: true });
  await writeFile(file, `${levelJson(level).replaceAll("\n", "\r\n")}\r\n`);
  console.log(`Saved ${path.relative(process.cwd(), file)}.`);
}

function fillOptions(
  base: Level,
  seed: number,
  options: Map<string, string>,
  defaultSeconds: number,
  padWith: HeroClass[] | undefined,
) {
  const timeLimitMs = numberOption(options, "time", defaultSeconds) * 1000;
  const minSteps = options.has("min-steps") ? numberOption(options, "min-steps", 1) : undefined;
  return fillOptionsFor(base, seed, timeLimitMs, { minSteps, padWith });
}

function paddingHeroes(options: Map<string, string>, steps: SequenceStep[]) {
  if (!options.has("pad")) {
    return undefined;
  }
  return options.has("heroes") ? parseHeroClasses(options.get("heroes")) : heroesIn(steps);
}

function reshapedText(asked: SequenceStep[], solved: SequenceStep[]) {
  const solution = describeSequence(solved);
  return solution === describeSequence(asked)
    ? undefined
    : `Steps were dropped, swapped or added; the solution is: ${solution}`;
}

async function fill({ positional, options }: Arguments) {
  const steps = parseSequence(positional.join(" "));
  const from = options.get("from");
  const base = from ? await loadLevel(from) : emptyLevel(today());
  const date = options.get("date") ?? base.date;
  const seed = numberOption(options, "seed", randomSeed());
  console.log(`Filling a board for ${steps.map(describeStep).join(" → ")} (seed ${seed})…`);
  const result = fillLevel(steps, fillOptions({ ...base, date }, seed, options, 60, paddingHeroes(options, steps)));
  for (const problem of result.problems) {
    console.log(`✗ ${problem}`);
  }
  if (!result.level) {
    if (result.attempts > 0) {
      console.log(`\n✗ No board found in ${result.attempts} attempts. Most common reasons:`);
      for (const [reason, count] of commonestRejections(result).slice(0, SHOWN_REJECTIONS)) {
        console.log(`  ${String(count).padStart(6)}× ${reason}`);
      }
    }
    return false;
  }
  console.log(`Found after ${result.attempts} attempts.`);
  const reshaped = reshapedText(steps, result.steps);
  if (reshaped) {
    console.log(reshaped);
  }
  printBoard(result.level);
  const passed = await verifyAndReport(result.level, result.steps, options, {
    generator: "Given sequence",
    how: `seed ${seed}${paddingHeroes(options, steps) ? " · padded" : ""}`,
    spoilers: askedSpoilers(steps, result.steps),
  });
  if (options.has("save")) {
    await save(result.level, options.has("force"));
  } else {
    console.log(`\nAdd --seed ${seed} --save to write it to src/game/puzzles/levels/${date}.json.`);
  }
  return passed;
}

function parseStepCount(text: string) {
  const [min, max = min] = text.split("-").map(Number);
  if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min) {
    throw new Error(`--steps must look like 4 or 3-5, not "${text}".`);
  }
  return { minSteps: min, maxSteps: max };
}

function parseHeroClasses(text: string | undefined): HeroClass[] {
  const known = Object.keys(HERO_TEMPLATES) as HeroClass[];
  if (text === undefined) {
    return GENERATOR_HERO_CLASSES;
  }
  return text.split(",").map((name) => {
    const heroClass = known.find((candidate) => candidate.toLowerCase() === name.trim().toLowerCase());
    if (!heroClass) {
      throw new Error(`Unknown hero "${name.trim()}". Known: ${known.join(", ")}.`);
    }
    return heroClass;
  });
}

async function generate({ options }: Arguments) {
  const seed = numberOption(options, "seed", randomSeed());
  const must = options.get("must");
  const { sequences, attempts } = generateSequences({
    ...parseStepCount(options.get("steps") ?? "4"),
    heroClasses: parseHeroClasses(options.get("heroes")),
    mustUse: must ? parseSequence(must) : [],
    count: numberOption(options, "count", 5),
    seed,
    maxAttempts: 100_000,
    withDirections: options.has("directions"),
  });
  console.log(`Generated ${sequences.length} sequences in ${attempts} attempts (seed ${seed}).\n`);
  const shouldFill = options.has("fill");
  let filled = 0;
  for (const [index, steps] of sequences.entries()) {
    const text = describeSequence(steps);
    console.log(`${String(index + 1).padStart(2)}. ${text}`);
    if (!shouldFill) {
      continue;
    }
    const fillSeed = seed + index + 1;
    const result = fillLevel(steps, fillOptions(emptyLevel(today()), fillSeed, options, 5, heroesIn(steps)));
    if (result.level && result.line) {
      filled++;
      const interest = describeInterest(interestOf(result.level, result.line));
      const made: Made = {
        generator: "Random sequence",
        how: `generate · seed ${fillSeed} · padded`,
        interest,
        spoilers: askedSpoilers(steps, result.steps),
      };
      const archived = options.has("archive") ? `, ${await archive(result.level, result.steps, made.generator)}` : "";
      const drafted = options.has("draft") ? `, ${await draft(result.level, result.steps, made)}` : "";
      const reproduce = [
        `--seed ${fillSeed} --pad`,
        ...(options.has("min-steps") ? [`--min-steps ${options.get("min-steps")}`] : []),
      ].join(" ");
      console.log(`    ✓ board found${archived}${drafted}: npm run puzzle -- fill "${text}" ${reproduce}`);
      const reshaped = reshapedText(steps, result.steps);
      if (reshaped) {
        console.log(`      ${reshaped}`);
      }
      console.log(`      ${interest}`);
    } else {
      const [[reason, count] = ["nothing tried", 0]] = commonestRejections(result);
      console.log(`    ✗ no board in ${result.attempts} attempts, mostly: ${reason} (${count}×)`);
    }
  }
  return shouldFill ? filled > 0 : sequences.length > 0;
}

function filledBy(worker: Worker, job: HarvestJob) {
  return workerReply<HarvestResult>(worker, job);
}

async function workerReply<Result>(worker: Worker, job: object): Promise<Result | undefined> {
  const settled = new AbortController();
  worker.postMessage(job);
  try {
    const [result] = await Promise.race([
      once(worker, "message", { signal: settled.signal }),
      once(worker, "exit", { signal: settled.signal }).then(() => [undefined]),
    ]);
    return result;
  } finally {
    settled.abort();
  }
}

async function harvest({ options }: Arguments) {
  const wanted = numberOption(options, "count", 5);
  const seed = numberOption(options, "seed", randomSeed());
  const heroClasses = parseHeroClasses(options.get("heroes"));
  const timeLimitMs = numberOption(options, "time", 60) * 1000;
  const { sequences } = generateSequences({
    ...parseStepCount(options.get("steps") ?? "10"),
    heroClasses,
    mustUse: [],
    count: HARVEST_SEQUENCES,
    seed,
    maxAttempts: 100_000,
  });
  const workers = Array.from({ length: availableParallelism() }, () => new Worker(new URL("./harvestWorker.mts", import.meta.url)));
  const stopWorkers = () => Promise.all(workers.map((worker) => worker.terminate()));
  console.log(`Looking for ${wanted} puzzles on ${workers.length} cores, ${timeLimitMs / 1000}s per sequence (seed ${seed})…\n`);
  const startedAt = Date.now();
  const queue = sequences.entries();
  let found = 0;
  let tried = 0;
  let archiving = Promise.resolve();
  const harvestWith = async (worker: Worker) => {
    for (let next = queue.next(); !next.done && found < wanted; next = queue.next()) {
      const [index, steps] = next.value;
      const jobStartedAt = Date.now();
      const job = { steps, base: emptyLevel(today()), seed: seed + index + 1, timeLimitMs, padWith: heroesIn(steps) };
      const result = await filledBy(worker, job);
      if (!result || found >= wanted) {
        return;
      }
      tried++;
      const label = `${String(index + 1).padStart(3)}. ${((Date.now() - jobStartedAt) / 1000).toFixed(1).padStart(5)}s`;
      if (!result.found) {
        console.log(`${label} ✗ ${result.reason}`);
        continue;
      }
      found++;
      if (found >= wanted) {
        void stopWorkers();
      }
      archiving = archiving.then(async () => {
        const made: Made = {
          generator: "Random sequence",
          how: `harvest · seed ${job.seed} · padded`,
          interest: result.interest,
          spoilers: askedSpoilers(steps, result.steps),
        };
        const archived = await archive(result.level, result.steps, made.generator);
        const drafted = options.has("draft") ? ` · ${await draft(result.level, result.steps, made)}` : "";
        console.log(`${label} ✓ ${archived}${drafted} · ${result.interest}\n        ${describeSequence(result.steps)}`);
      });
      await archiving;
    }
  };
  try {
    await Promise.all(workers.map(harvestWith));
  } finally {
    await stopWorkers();
  }
  const minutes = ((Date.now() - startedAt) / 60_000).toFixed(1);
  console.log(`\nFound ${found} of ${wanted} from ${tried} sequences in ${minutes} min.`);
  return found >= wanted;
}

type BenchJob = { label: string; steps: SequenceStep[]; seed: number };

function benchJobs(options: Map<string, string>, heroClasses: HeroClass[]): BenchJob[] {
  const perSet = numberOption(options, "sequences", 26);
  return Array.from({ length: BENCH_SETS }, (_, set) => {
    const setSeed = BENCH_SEED + set * BENCH_SEED_STEP;
    const { sequences } = generateSequences({
      ...parseStepCount(options.get("steps") ?? "10"),
      heroClasses,
      mustUse: [],
      count: perSet,
      seed: setSeed,
      maxAttempts: 100_000,
    });
    return sequences.map((steps, index) => ({ label: `${set + 1}.${index + 1}`, steps, seed: setSeed + index + 1 }));
  }).flat();
}

function tallied(reasons: string[]) {
  const counts = new Map<string, number>();
  for (const reason of reasons) {
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  return [...counts]
    .sort(([first, firstCount], [second, secondCount]) => secondCount - firstCount || first.localeCompare(second))
    .map(([reason, count]) => `${String(count).padStart(5)}  ${reason}`);
}

function causeOf(reason: string) {
  return reason.split(": ").at(-1) ?? reason;
}

async function bench({ options }: Arguments) {
  const heroClasses = parseHeroClasses(options.get("heroes"));
  const timeLimitMs = numberOption(options, "time", 60) * 1000;
  const jobs = benchJobs(options, heroClasses);
  const workers = Array.from({ length: availableParallelism() }, () => new Worker(new URL("./harvestWorker.mts", import.meta.url)));
  console.log(`Benchmarking ${jobs.length} sequences on ${workers.length} cores, ${timeLimitMs / 1000}s each…\n`);
  const startedAt = Date.now();
  const queue = jobs.values();
  const failures: string[] = [];
  let hits = 0;
  let archiving = Promise.resolve();
  const benchWith = async (worker: Worker) => {
    for (let next = queue.next(); !next.done; next = queue.next()) {
      const { label, steps, seed } = next.value;
      const jobStartedAt = Date.now();
      const result = await filledBy(worker, { steps, base: emptyLevel(today()), seed, timeLimitMs, padWith: heroesIn(steps) });
      const timed = `${label.padStart(5)} ${((Date.now() - jobStartedAt) / 1000).toFixed(1).padStart(5)}s`;
      if (!result) {
        return;
      }
      if (!result.found) {
        failures.push(result.reason);
        console.log(`${timed} ✗ ${result.reason}`);
        continue;
      }
      hits++;
      archiving = archiving.then(async () => {
        const made: Made = {
          generator: "Random sequence",
          how: `bench ${label} · seed ${seed} · padded`,
          interest: result.interest,
          spoilers: askedSpoilers(steps, result.steps),
        };
        const archived = options.has("archive") ? `, ${await archive(result.level, result.steps, made.generator)}` : "";
        const drafted = options.has("draft") ? `, ${await draft(result.level, result.steps, made)}` : "";
        console.log(`${timed} ✓ ${result.steps.length} steps${archived}${drafted} · ${result.interest}`);
        console.log(`             ${describeSequence(result.steps)}`);
      });
      await archiving;
    }
  };
  try {
    await Promise.all(workers.map(benchWith));
  } finally {
    await Promise.all(workers.map((worker) => worker.terminate()));
  }
  const minutes = ((Date.now() - startedAt) / 60_000).toFixed(1);
  console.log(`\nHits: ${hits} of ${jobs.length} in ${minutes} min.`);
  console.log(`\nFailures by reason:\n${tallied(failures).join("\n")}`);
  console.log(`\nFailures by cause:\n${tallied(failures.map(causeOf)).join("\n")}`);
  return true;
}

async function motif({ options }: Arguments) {
  const wanted = numberOption(options, "count", 5);
  const seed = numberOption(options, "seed", randomSeed());
  const heroClasses = parseHeroClasses(options.get("heroes"));
  const steps = numberOption(options, "steps", 8);
  const timeLimitMs = numberOption(options, "time", 60) * 1000;
  const tries = numberOption(options, "tries", MOTIF_TRIES);
  const workers = Array.from({ length: availableParallelism() }, () => new Worker(new URL("./motifWorker.mts", import.meta.url)));
  const stopWorkers = () => Promise.all(workers.map((worker) => worker.terminate()));
  console.log(
    `Looking for ${wanted} Overwatch line puzzles on ${workers.length} cores, ${timeLimitMs / 1000}s per plan (seed ${seed})…\n`,
  );
  const startedAt = Date.now();
  const queue = Array.from({ length: tries }, (_, index) => index).values();
  const failures: string[] = [];
  let found = 0;
  let tried = 0;
  let archiving = Promise.resolve();
  const harvestWith = async (worker: Worker) => {
    for (let next = queue.next(); !next.done && found < wanted; next = queue.next()) {
      const jobSeed = seed + next.value;
      const jobStartedAt = Date.now();
      const job: MotifJob = { seed: jobSeed, timeLimitMs, heroClasses, steps, date: today() };
      const result = await workerReply<MotifResult>(worker, job);
      if (!result || found >= wanted) {
        return;
      }
      tried++;
      const label = `${String(jobSeed).padStart(11)} ${((Date.now() - jobStartedAt) / 1000).toFixed(1).padStart(5)}s`;
      if (!result.found) {
        failures.push(result.reason);
        console.log(`${label} ✗ ${result.reason}${result.plan ? `\n        ${result.plan}` : ""}`);
        continue;
      }
      found++;
      if (found >= wanted) {
        void stopWorkers();
      }
      archiving = archiving.then(async () => {
        const made: Made = {
          generator: "Overwatch line motif",
          how: `seed ${jobSeed}`,
          interest: result.interest,
          spoilers: result.plan.split("; "),
        };
        const archived = options.has("archive") ? ` · ${await archive(result.level, result.steps, made.generator)}` : "";
        const drafted = options.has("draft") ? ` · ${await draft(result.level, result.steps, made)}` : "";
        console.log(`${label} ✓${archived}${drafted} · ${result.interest}\n        ${result.plan}\n        ${describeSequence(result.steps)}`);
        printBoard(result.level);
      });
      await archiving;
    }
  };
  try {
    await Promise.all(workers.map(harvestWith));
  } finally {
    await stopWorkers();
  }
  const minutes = ((Date.now() - startedAt) / 60_000).toFixed(1);
  console.log(`\nFound ${found} of ${wanted} from ${tried} plans in ${minutes} min.`);
  console.log(`\nFailures by reason:\n${tallied(failures).join("\n")}`);
  return found >= wanted;
}

const COMMANDS: Record<string, (args: Arguments) => Promise<boolean>> = { check, fill, generate, harvest, bench, motif };

const givenArguments = process.argv.slice(2);
const [command = "", ...rest] = givenArguments[0]?.startsWith("--") !== false ? ["harvest", ...givenArguments] : givenArguments;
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
