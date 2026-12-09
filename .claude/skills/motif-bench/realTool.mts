import { readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { ROOK_DIRECTIONS, pathTo, samePosition, type Position } from "../../../src/game/board";
import { tokensYouHave } from "../../../src/game/costs";
import type { HeroClass } from "../../../src/game/heroes";
import { monsterId, puzzleFromLevel, settledLevel } from "../../../src/game/level";
import { tokensOnTile, visibleTiles, type PuzzleState } from "../../../src/game/puzzle";
import { hasStatus } from "../../../src/game/statuses";
import { countOf } from "../../../src/game/tokens";
import { rayFrom } from "../../../src/game/solver/boardEdits";
import { fitHitPoints } from "../../../src/game/solver/fill";
import type { GenerationProblem, MotifPlan } from "../../../src/game/solver/motifs";
import { applyMove, type Move } from "../../../src/game/solver/moves";
import { overwatchLinePlan } from "../../../src/game/solver/overwatchLine";
import { mulberry32 } from "../../../src/game/solver/random";
import { describeStep, directionName, type SequenceStep } from "../../../src/game/solver/sequence";
import { lineWithoutStep } from "../../../src/game/solver/verify";

type Verdict =
  | { seed: number; result: "no plan" }
  | { seed: number; tool: string; action: string; result: "needed" }
  | { seed: number; tool: string; action: string; result: "board broken"; why: string }
  | { seed: number; tool: string; action: string; result: "droppable"; why: string; by: string };

type Tally = Record<string, number>;

type Row = Verdict & { problems?: Tally };

type Geometry = { goblinAt: Position; goblinId: string; line: Position[] };

type ProblemTable = "ended" | "retried";

const HERO_CLASSES: HeroClass[] = ["Fighter", "Priest", "Rogue"];
const PLAN_DATE = "2026-12-04";
const REAL_ROLE_SUFFIX = " the Goblin's line";
const UNTRACEABLE = new Set(["crossing skips the line", "crosser gone", "other"]);
const KEY_SEPARATOR = "\t";
const PROBLEM_TABLES: { table: ProblemTable; title: string; shown: number }[] = [
  { table: "ended", title: "Plan attempts ended by", shown: Infinity },
  { table: "retried", title: "Retried failures (rollouts, fake spots)", shown: 30 },
];
const ACTIONS_SHOWN = 3;

function roleKind({ role }: SequenceStep) {
  const name = role?.name ?? "";
  if (name.startsWith("prepares")) {
    return "setup";
  }
  if (name.startsWith("readies")) {
    return "lifted";
  }
  if (name.endsWith(REAL_ROLE_SUFFIX)) {
    return "real";
  }
  if (name === "crosses the line") {
    return "crossing";
  }
  if (name.startsWith("the fake") || name.endsWith("at the start")) {
    return "fake";
  }
  if (name === "kills the Goblin") {
    return "kill";
  }
  if (name.startsWith("lets")) {
    return "lead-in";
  }
  return name === "" ? "pad" : "reason/other";
}

function geometryOf(summary: string): Geometry {
  const [, named, column, row] = summary.match(/Overwatch line (\w+) of (\d+),(\d+)/) ?? [];
  const direction = ROOK_DIRECTIONS.find((rook) => directionName(rook) === named);
  if (!direction) {
    throw new Error(`No Overwatch line in the plan summary: ${summary}`);
  }
  const goblinAt = { column: Number(column), row: Number(row) };
  return { goblinAt, goblinId: monsterId({ kind: "goblin", position: goblinAt }), line: rayFrom(goblinAt, direction) };
}

function whyCrossingIsSafe(state: PuzzleState, crossing: Move, { goblinAt, goblinId, line }: Geometry) {
  const crosser = state.heroes.find(({ id }) => id === crossing.heroId);
  if (!crosser) {
    return "crosser gone";
  }
  const isOnLine = (position: Position) => line.some((tile) => samePosition(tile, position));
  const entered = pathTo(crosser.position, crossing.target).filter(isOnLine);
  if (entered.length === 0) {
    return "crossing skips the line";
  }
  const goblin = state.monsters.find(({ id }) => id === goblinId);
  if (!goblin) {
    return "Goblin dead";
  }
  if (!samePosition(goblin.position, goblinAt)) {
    return "Goblin moved";
  }
  if (hasStatus(goblin, "blinded")) {
    return "Goblin blinded";
  }
  if (tokensYouHave(state, goblin, "arrow") === 0) {
    return "Goblin has no Arrow";
  }
  if (hasStatus(crosser, "blocking") || hasStatus(crosser, "blockingArea")) {
    return "crosser protected";
  }
  const seen = visibleTiles(state, goblin.position);
  if (entered.every((position) => !seen.some((tile) => samePosition(tile, position)))) {
    return "Goblin's sight blocked";
  }
  const isRadianceGone = entered.every((position) => countOf(tokensOnTile(state, position), "radiance") === 0);
  if (isRadianceGone && countOf(crosser.tokens, "radiance") === 0) {
    return "line Radiance gone";
  }
  return countOf(crosser.tokens, "darkness") > 0 ? "crosser carries Darkness" : "other";
}

function culpritOf(why: string, states: PuzzleState[], steps: SequenceStep[], crossing: Move, geometry: Geometry) {
  if (UNTRACEABLE.has(why)) {
    return "-";
  }
  const holdsAfter = (index: number) => whyCrossingIsSafe(states[index], crossing, geometry) === why;
  if (holdsAfter(0)) {
    return "the start";
  }
  const culprit = steps.find((_, index) => holdsAfter(index + 1));
  return culprit ? `${roleKind(culprit)} ${describeStep(culprit)}` : "-";
}

function problemKey({ stage, why, step, final }: GenerationProblem) {
  const table: ProblemTable = final ? "ended" : "retried";
  const role = step ? roleKind(step) : "-";
  const action = step ? describeStep(step) : "-";
  return [table, stage, role, why.replace(/\d+,\d+/g, "x,y"), action].join(KEY_SEPARATOR);
}

function analysed(seed: number): Row {
  const problems: Tally = {};
  const report = (problem: GenerationProblem) => {
    const key = problemKey(problem);
    problems[key] = (problems[key] ?? 0) + 1;
  };
  const plan = overwatchLinePlan(mulberry32(seed), { heroClasses: HERO_CLASSES, steps: 0, date: PLAN_DATE, report });
  return { ...verdictOn(seed, plan), problems };
}

function verdictOn(seed: number, plan: MotifPlan | undefined): Verdict {
  if (!plan) {
    return { seed, result: "no plan" };
  }
  const realIndex = plan.steps.findIndex((step) => roleKind(step) === "real");
  const real = plan.steps[realIndex];
  const named = { seed, tool: real.role?.name.replace(REAL_ROLE_SUFFIX, "") ?? "-", action: describeStep(real) };
  const preferred = plan.steps.flatMap((step) => plan.preferredMoves.get(step) ?? []);
  const fitted = fitHitPoints(settledLevel(plan.base), plan.steps, preferred);
  if (typeof fitted === "string") {
    return { ...named, result: "board broken", why: fitted };
  }
  const withoutReal = lineWithoutStep(fitted, plan.steps, realIndex);
  if (!withoutReal) {
    return { ...named, result: "needed" };
  }
  const steps = plan.steps.filter((_, index) => index !== realIndex);
  const crossingIndex = steps.findIndex((step) => roleKind(step) === "crossing");
  const crossing = withoutReal[crossingIndex];
  if (!crossing) {
    return { ...named, result: "droppable", why: "no crossing", by: "-" };
  }
  const states = withoutReal.reduce((played, move) => [...played, applyMove(played[played.length - 1], move)], [puzzleFromLevel(fitted)]);
  const geometry = geometryOf(plan.summary);
  const why = whyCrossingIsSafe(states[crossingIndex], crossing, geometry);
  return { ...named, result: "droppable", why, by: culpritOf(why, states, steps, crossing, geometry) };
}

function described(row: Row) {
  if (row.result === "no plan") {
    return `${row.seed}: no plan`;
  }
  const detail = row.result === "droppable" ? ` (${row.why}, by ${row.by})` : row.result === "board broken" ? ` (${row.why})` : "";
  return `${row.seed}: ${row.action} ${row.result}${detail}`;
}

function analysedIn(seeds: number[]): Promise<Row[]> {
  return new Promise((resolve, reject) => {
    const rows: Row[] = [];
    const worker = new Worker(new URL(import.meta.url), { workerData: seeds });
    worker.on("message", (row: Row) => {
      rows.push(row);
      console.log(described(row));
      if (rows.length === seeds.length) {
        resolve(rows);
      }
    });
    worker.once("error", reject);
  });
}

function byCount(counts: Map<string, number>) {
  return [...counts].sort(([, first], [, second]) => second - first);
}

function tally(values: string[]) {
  const counts = new Map<string, number>();
  values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  return byCount(counts);
}

function summedProblems(rows: Row[]) {
  const summed = new Map<string, number>();
  for (const { problems } of rows) {
    Object.entries(problems ?? {}).forEach(([key, count]) => summed.set(key, (summed.get(key) ?? 0) + count));
  }
  return summed;
}

function groupedProblems(summed: Map<string, number>, wanted: ProblemTable) {
  const groups = new Map<string, { count: number; actions: Map<string, number> }>();
  for (const [key, count] of summed) {
    const [table, stage, role, why, action] = key.split(KEY_SEPARATOR);
    if (table !== wanted) {
      continue;
    }
    const name = [stage, ...(role === "-" ? [] : [role]), why].join(" | ");
    const group = groups.get(name) ?? { count: 0, actions: new Map<string, number>() };
    group.count += count;
    if (action !== "-") {
      group.actions.set(action, (group.actions.get(action) ?? 0) + count);
    }
    groups.set(name, group);
  }
  return [...groups].sort(([, first], [, second]) => second.count - first.count);
}

function printProblems(rows: Row[], before: Row[] | undefined) {
  const summed = summedProblems(rows);
  const earlier = before?.some(({ problems }) => problems) ? summedProblems(before) : undefined;
  for (const { table, title, shown } of PROBLEM_TABLES) {
    const groups = groupedProblems(summed, table);
    const was = earlier && new Map(groupedProblems(earlier, table).map(([name, { count }]) => [name, count]));
    const total = groups.reduce((sum, [, { count }]) => sum + count, 0);
    console.log(`\n${title}: ${total} in ${groups.length} kinds`);
    for (const [name, { count, actions }] of groups.slice(0, shown)) {
      const top = byCount(actions)
        .slice(0, ACTIONS_SHOWN)
        .map(([action, times]) => `${action} ${times}`)
        .join(", ");
      const earlierCount = was ? ` (was ${was.get(name) ?? 0})` : "";
      console.log(`  ${String(count).padStart(7)}x ${name}${earlierCount}${top ? ` · ${top}` : ""}`);
    }
  }
}

function printSummary(label: string, rows: Row[]) {
  const plans = rows.filter((row) => row.result !== "no plan");
  console.log(`\n${label}: plans ${plans.length}/${rows.length}`);
  for (const [action] of tally(plans.map(({ action }) => action))) {
    const ofAction = plans.filter((row) => row.action === action);
    const count = (result: Row["result"]) => ofAction.filter((row) => row.result === result).length;
    console.log(
      `  ${action.padEnd(22)} needed ${count("needed")} of ${ofAction.length}, droppable ${count("droppable")}, broken ${count("board broken")}`,
    );
  }
  const reasons = plans.flatMap((row) => (row.result === "droppable" ? [`${row.why} (by ${row.by})`] : []));
  console.log(`  droppable because: ${tally(reasons).map(([why, count]) => `${count}x ${why}`).join("; ") || "-"}`);
}

function printChanges(before: Row[], after: Row[]) {
  const actionOf = (rows: Row[], seed: number) => {
    const row = rows.find((each) => each.seed === seed);
    return row && row.result !== "no plan" ? row.action : undefined;
  };
  const seeds = before.map(({ seed }) => seed);
  const lost = seeds.flatMap((seed) => (actionOf(after, seed) ? [] : (actionOf(before, seed) ?? [])));
  const gained = seeds.flatMap((seed) => (actionOf(before, seed) ? [] : (actionOf(after, seed) ?? [])));
  const show = (actions: string[]) => tally(actions).map(([action, count]) => `${count}x ${action}`).join(", ") || "-";
  console.log(`\nPlans lost: ${show(lost)}\nPlans gained: ${show(gained)}`);
}

function readRows(file: string): Row[] {
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line));
}

function parsedOptions(args: string[]) {
  const options = new Map<string, string>();
  for (let index = 0; index < args.length; index += 2) {
    options.set(args[index].replace(/^--/, ""), args[index + 1] ?? "");
  }
  return options;
}

async function main() {
  const options = parsedOptions(process.argv.slice(2));
  const [from, to] = (options.get("seeds") ?? "1-96").split("-").map(Number);
  const seeds = Array.from({ length: to - from + 1 }, (_, index) => from + index);
  const cores = availableParallelism();
  const chunks = Array.from({ length: cores }, (_, core) => seeds.filter((_, index) => index % cores === core));
  const rows = (await Promise.all(chunks.filter((chunk) => chunk.length > 0).map(analysedIn)))
    .flat()
    .sort((first, second) => first.seed - second.seed);
  const out = options.get("out");
  if (out) {
    writeFileSync(out, rows.map((row) => `${JSON.stringify(row)}\n`).join(""));
  }
  const against = options.get("against");
  const before = against ? readRows(against).filter(({ seed }) => seeds.includes(seed)) : undefined;
  if (before) {
    printSummary("before", before);
  }
  printSummary(before ? "after" : "plans", rows);
  if (before) {
    printChanges(before, rows);
  }
  printProblems(rows, before);
}

if (isMainThread) {
  await main();
} else {
  const seeds: number[] = workerData;
  seeds.forEach((seed) => parentPort?.postMessage(analysed(seed)));
}
