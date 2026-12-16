import { ACTION_RULES, actionAvailability, type Availability } from "../actions";
import { samePosition, type Position } from "../board";
import type { HeroClass } from "../heroes";
import {
  changeTileTokens,
  hasWall,
  levelProblems,
  monsterId,
  placePiece,
  puzzleFromLevel,
  settledLevel,
  type Level,
} from "../level";
import { MONSTER_TEMPLATES, isArmed } from "../monsters";
import { unitAt, type PuzzleState } from "../puzzle";
import { tokenNeededFor } from "../statuses";
import type { TokenType } from "../tokens";
import {
  aRandomTokenType,
  MONSTER_KINDS,
  editableMonsters,
  freePositions,
  isTaken,
  mutated,
  nearbyTiles,
  spareTokenStacks,
  withHeroAt,
  withHeroes,
  withHeroMoved,
  withHeroTokens,
  withMonsterAt,
  withMonsterMoved,
  withOneTokenLess,
  withScenery,
  withoutGimmick,
  type Edits,
} from "./boardEdits";
import { ACTION_TRAITS, DEFENSIVE_ACTIONS, DISARMING_ACTIONS, GUARDING_ACTIONS, sequenceProblems } from "./feasibility";
import {
  paddedSequence,
  withBeneficiaryInserted,
  withFinisherAppended,
  withRepeatInserted,
  withStepInserted,
} from "./generate";
import { interestOf, solutionTiles } from "./interest";
import { actionName, applyMove, moveKey, sameMove, type Move } from "./moves";
import {
  hallowedGroundSetups,
  lastBlowSetups,
  stateBefore,
  stuckStepSetups,
  threatSetups,
  zapChainSetup,
  type Setup,
} from "./patterns";
import { mulberry32, pick, shuffled } from "./random";
import {
  describeStep,
  isPinned,
  playedAsStep,
  roleMoves,
  sequenceMoves,
  whyStepIsStuck,
  type SequenceStep,
} from "./sequence";
import { checkKit, checkSequence, endOfSequence, lineWithoutStep, type ActionRef, type SequenceRun } from "./verify";

export type MotifCheck = {
  brokenAtStart: (level: Level) => string | undefined;
  brokenWhenSolved: (level: Level) => string | undefined;
};

export type FillOptions = {
  base: Level;
  seed: number;
  maxAttempts: number;
  timeLimitMs: number;
  kitTimeLimitMs: number;
  minSteps?: number;
  padWith?: HeroClass[];
  motif?: MotifCheck;
  preferredMoves?: ReadonlyMap<SequenceStep, Move>;
};

export type FillResult = {
  level?: Level;
  line?: Move[];
  steps: SequenceStep[];
  problems: string[];
  attempts: number;
  rejections: Map<string, number>;
};

type Stage =
  | { kind: "stuck" | "failed" | "idleAttack" | "unneeded"; index: number }
  | { kind: "unfitted" | "motifBroken"; reason: string }
  | { kind: "skippable"; action: ActionRef }
  | { kind: "solved" };

type Evaluation = { raw: Level; level: Level; line: Move[]; run: SequenceRun; stage: Stage; score: number };

type Search = {
  steps: SequenceStep[];
  askedSteps: number;
  options: FillOptions;
  edits: Edits;
  deadline: number;
  effort: { evaluations: number };
};

type Elite = { evaluation: Evaluation; climbs: number };

const STALL_PROPOSALS_PER_STEP = 8;
const ELITE_POOL_SIZE = 4;
const MAX_CLIMBS_PER_ELITE = 4;
const RESUME_CHANCE = 0.7;
const KICK_EDITS = 2;
const DROPPABLE_BEFORE_PADDING = 3;
const MAX_RESHAPES = 10;
const STUCK_CLIMBS_BEFORE_SWAP = 3;
const MAX_EXTRA_STEPS = 3;
const PROBES_PER_PROPOSAL = 12;
const THREAT_PROBES = 24;
const TARGETED_CHANCE = 0.7;
const HALLOWED_SETUP_CHANCE = 0.35;
const LAST_BLOW_CHANCE = 0.5;
const POLISH_ITERATIONS = 120;
const REPAIR_HERO_TOKEN_BUDGET = 2;
const BOARD_REPAIR_CHOICES = 3;
const AVAILABILITY_PROGRESS_LEGAL = 3;
const HERO_REPAIR_CHOICES = 1;
const POLISH_FOCUS_CHANCE = 0.7;
const MAX_FITTING_ROUNDS = 4;
const KIT_TIME_LIMIT_MS = 20_000;
const TOKEN_AMOUNTS = [1, 2, 3];
const GIMMICK_TOKENS = MONSTER_KINDS.flatMap((kind) => tokenNeededFor(MONSTER_TEMPLATES[kind].gimmick) ?? []);

function playRandomly(search: Search, start: PuzzleState, preferred: (Move | undefined)[]): SequenceRun {
  const { steps } = search;
  const line: Move[] = [];
  let state = start;
  for (const index of steps.keys()) {
    const ended = endOfSequence(state, line.length, steps.length);
    const moves = ended ? [] : sequenceMoves(state, steps, index);
    const kept = preferred.at(index);
    const move = (kept && moves.find((candidate) => sameMove(candidate, kept))) ?? pick(search.edits.random, moves);
    if (ended || !move) {
      return { line, outcome: ended ?? "stuck", state };
    }
    state = applyMove(state, move);
    line.push(move);
  }
  return { line, outcome: endOfSequence(state, line.length, steps.length) ?? "monstersLeft", state };
}

function replayLine(start: PuzzleState, steps: SequenceStep[], line: Move[]): SequenceRun {
  let state = start;
  for (const [index, move] of line.entries()) {
    const ended = endOfSequence(state, index, steps.length);
    const next = ended ? undefined : playedAsStep(state, steps[index], move);
    if (!next) {
      return { line: line.slice(0, index), outcome: ended ?? "stuck", state };
    }
    state = next;
  }
  return { line, outcome: endOfSequence(state, line.length, steps.length) ?? "monstersLeft", state };
}

const REJECTED_RUN: Record<Exclude<SequenceRun["outcome"], "won">, string> = {
  stuck: "lowering monster HP breaks the sequence",
  failed: "a monster harms a hero",
  wonEarly: "every monster dies before the last step",
  monstersLeft: "monsters survive",
};

function withHitPointsFitted(level: Level, end: PuzzleState, untouchedBecomeWalls: boolean): Level {
  const hpLeft = new Map(end.monsters.map(({ id, hp }) => [id, hp]));
  const untouched = level.monsters.filter((monster) => hpLeft.get(monsterId(monster)) === monster.hp);
  const lowered = {
    ...level,
    monsters: level.monsters.flatMap((monster) => {
      const left = hpLeft.get(monsterId(monster));
      if (left === undefined) {
        return [monster];
      }
      const taken = monster.hp - left;
      return taken > 0 ? [{ ...monster, hp: taken }] : [];
    }),
  };
  return untouchedBecomeWalls
    ? untouched.reduce((walled, { position }) => placePiece(walled, { kind: "wall" }, position), lowered)
    : lowered;
}

export function fitHitPoints(level: Level, steps: SequenceStep[], line: Move[]): Level | string {
  let fitted = level;
  for (let round = 0; round < MAX_FITTING_ROUNDS; round++) {
    const run = replayLine(puzzleFromLevel(fitted), steps, line);
    if (run.outcome === "won") {
      return fitted;
    }
    if (run.outcome !== "monstersLeft") {
      return REJECTED_RUN[run.outcome];
    }
    const lowered = withHitPointsFitted(fitted, run.state, false);
    const loweringBreaks = replayLine(puzzleFromLevel(lowered), steps, line).outcome === "stuck";
    fitted = loweringBreaks ? withHitPointsFitted(fitted, run.state, true) : lowered;
  }
  return REJECTED_RUN.monstersLeft;
}

function totalHp(state: PuzzleState) {
  return state.monsters.reduce((total, { hp }) => total + hp, 0);
}

function monsterPlaces(state: PuzzleState) {
  return state.monsters.map(({ id, position }) => `${id}@${position.column},${position.row}`).join(" ");
}

function isIdle(before: PuzzleState, after: PuzzleState, { actionId }: SequenceStep) {
  const { attacks, pushes } = ACTION_TRAITS[actionId];
  const hasMovedMonsters = pushes && monsterPlaces(after) !== monsterPlaces(before);
  return attacks && totalHp(after) >= totalHp(before) && !hasMovedMonsters;
}

function idleAttack(start: PuzzleState, steps: SequenceStep[], line: Move[]) {
  let state = start;
  for (const [index, move] of line.entries()) {
    const next = applyMove(state, move);
    if (isIdle(state, next, steps[index])) {
      return index;
    }
    state = next;
  }
  return undefined;
}

function evaluate(search: Search, candidate: Level, preferred: (Move | undefined)[]): Evaluation {
  search.effort.evaluations++;
  const raw = settledLevel(candidate);
  const { steps } = search;
  const count = steps.length;
  const motifBroken = search.options.motif?.brokenAtStart(raw);
  if (motifBroken) {
    const run: SequenceRun = { line: [], outcome: "stuck", state: puzzleFromLevel(raw) };
    return { raw, level: raw, line: [], run, stage: { kind: "motifBroken", reason: motifBroken }, score: -1 };
  }
  const run = playRandomly(search, puzzleFromLevel(raw), preferred);
  const at = (stage: Stage, score: number, level = raw, line = run.line): Evaluation => ({
    raw,
    level,
    line,
    run,
    stage,
    score,
  });
  if (run.outcome === "stuck" || run.outcome === "wonEarly") {
    return at({ kind: "stuck", index: run.line.length }, run.line.length);
  }
  if (run.outcome === "failed") {
    return at({ kind: "failed", index: run.line.length - 1 }, run.line.length - 1);
  }
  const idle = idleAttack(puzzleFromLevel(raw), steps, run.line);
  if (idle !== undefined) {
    return at({ kind: "idleAttack", index: idle }, count);
  }
  const fitted = fitHitPoints(raw, steps, run.line);
  if (typeof fitted === "string") {
    return at({ kind: "unfitted", reason: fitted }, count + 0.5);
  }
  if (levelProblems(fitted).length > 0) {
    return at({ kind: "unfitted", reason: "the level is invalid" }, count + 0.5);
  }
  const sequence = checkSequence(fitted, steps);
  if (!sequence.line) {
    return at({ kind: "unfitted", reason: "the sequence does not win" }, count + 0.5);
  }
  const pinnedUnneeded = sequence.unneededSteps.filter((index) => isPinned(steps[index]));
  const unneeded = pick(search.edits.random, pinnedUnneeded.length > 0 ? pinnedUnneeded : sequence.unneededSteps);
  if (unneeded !== undefined) {
    const neededSteps = count - sequence.unneededSteps.length;
    return at({ kind: "unneeded", index: unneeded }, count + 1 + neededSteps, fitted, sequence.line);
  }
  const motifUnsolved = search.options.motif?.brokenWhenSolved(fitted);
  if (motifUnsolved) {
    return at({ kind: "motifBroken", reason: motifUnsolved }, 2 * count + 1.25, fitted, sequence.line);
  }
  const kitDeadline = Math.min(search.deadline, Date.now() + search.options.kitTimeLimitMs);
  const skippable = checkKit(fitted, steps, sequence.line, kitDeadline).find(({ needed }) => needed === false);
  if (skippable) {
    return at({ kind: "skippable", action: skippable.action }, 2 * count + 1.5, fitted, sequence.line);
  }
  return at({ kind: "solved" }, 2 * count + 2, fitted, sequence.line);
}

const AVAILABILITY_PROGRESS: Partial<Record<Availability, number>> = { cannotPay: 0, noTarget: 1, ready: 2 };

function progressAt(state: PuzzleState, sequenceStep: SequenceStep) {
  const hero = state.heroes.find(({ heroClass }) => heroClass === sequenceStep.heroClass);
  if (!hero || state.failure) {
    return -1;
  }
  if (roleMoves(state, sequenceStep).length > 0) {
    return AVAILABILITY_PROGRESS_LEGAL;
  }
  return AVAILABILITY_PROGRESS[actionAvailability(state, hero, sequenceStep.actionId)] ?? -1;
}

function progressWith(search: Search, level: Level, prefix: Move[]) {
  const { line, state } = replayLine(puzzleFromLevel(settledLevel(level)), search.steps, prefix);
  return line.length === prefix.length ? progressAt(state, search.steps[prefix.length]) : -1;
}

function repairs(search: Search, level: Level, { line, state }: SequenceRun): Level[] {
  const { edits } = search;
  const sequenceStep = search.steps[line.length];
  const hero = state.heroes.find(({ heroClass }) => heroClass === sequenceStep.heroClass);
  const availability = hero && actionAvailability(state, hero, sequenceStep.actionId);
  if (!hero || availability === "used" || availability === "failed") {
    return [];
  }
  const { cost } = ACTION_RULES[sequenceStep.actionId];
  const { needs } = ACTION_TRAITS[sequenceStep.actionId];
  const isPaying = availability === "cannotPay" && cost !== undefined;
  const tokenTypes = isPaying ? [cost.type] : needs.length > 0 ? needs : [aRandomTokenType(edits.random)];
  const bundles = tokenTypes.length > 1 ? [...tokenTypes.map((type) => [type]), tokenTypes] : [tokenTypes];
  const tokenFixes = (place: (placed: Level, type: TokenType, amount: number) => Level | undefined) =>
    bundles.flatMap((types) =>
      TOKEN_AMOUNTS.map(
        (amount) => () => types.reduce<Level | undefined>((placed, type) => placed && place(placed, type, amount), level),
      ),
    );
  const heroTiles = state.heroes.map(({ position }) => position);
  const tiles = isPaying ? [hero.position] : uniquePositions([...nearbyTiles(hero.position, sequenceStep.direction), ...heroTiles]);
  const freeTiles = tiles.filter((tile) => !isTaken(level, tile) && !unitAt(state, tile));
  const movableMonsters = level.monsters.filter(({ position }) => !isTaken(edits.base, position));
  const floorFixes = tiles
    .filter((tile) => !hasWall(level, tile))
    .flatMap((tile) => tokenFixes((placed, type, amount) => changeTileTokens(placed, tile, type, amount)));
  const monsterFixes = isPaying
    ? []
    : [
        ...freeTiles.map((tile) => () => withMonsterAt(level, edits, tile)),
        ...freeTiles.flatMap((tile) => movableMonsters.map((monster) => () => withMonsterMoved(level, monster, tile))),
      ];
  const heroFixes = level.heroes.flatMap(({ position }) =>
    tokenFixes((placed, type, amount) => withHeroTokens(placed, edits, position, type, amount, REPAIR_HERO_TOKEN_BUDGET)),
  );
  const tokensFirst = isPaying || needs.length > 0;
  const isMisfit = availability === "ready" && isPinned(sequenceStep);
  const relocations = isMisfit
    ? freePositions(level).map((position) => () => withHeroAt(level, edits, sequenceStep.heroClass, position))
    : [];
  const boardFixes = [
    ...shuffled(edits.random, relocations),
    ...shuffled(edits.random, tokensFirst ? floorFixes : monsterFixes),
    ...shuffled(edits.random, tokensFirst ? monsterFixes : floorFixes),
  ];
  const working = (fixes: Setup[], wanted: number) => {
    const found: Level[] = [];
    for (const fix of fixes) {
      const fixed = found.length < wanted ? fix() : undefined;
      if (fixed && progressWith(search, fixed, line) > progressAt(state, sequenceStep)) {
        found.push(fixed);
      }
    }
    return found;
  };
  const repairs = [
    ...working(boardFixes, BOARD_REPAIR_CHOICES),
    ...working(shuffled(edits.random, heroFixes), HERO_REPAIR_CHOICES),
  ];
  const moved = withHeroMoved(level, edits, sequenceStep.heroClass);
  return repairs.length > 0 ? repairs : moved ? [moved] : [];
}

function uniquePositions(positions: Position[]) {
  return positions.filter((position, index) => positions.findIndex((other) => samePosition(other, position)) === index);
}

function heroArea(search: Search, current: Evaluation, index: number): Position[] {
  const sequenceStep = search.steps[index];
  const hero = stateBefore(current.raw, current.run.line, index).heroes.find(
    ({ heroClass }) => heroClass === sequenceStep.heroClass,
  );
  return hero ? nearbyTiles(hero.position, sequenceStep.direction) : [];
}

function harmingMonsters({ raw, run }: Evaluation) {
  const failure = run.state.failure;
  if (!failure || !("gimmick" in failure)) {
    return [];
  }
  return raw.monsters.filter(({ kind }) => {
    const { name, gimmick } = MONSTER_TEMPLATES[kind];
    return name === failure.monsterName && gimmick === failure.gimmick;
  });
}

function tilesBetween(from: Position, to: Position): Position[] {
  const columnStep = Math.sign(to.column - from.column);
  const rowStep = Math.sign(to.row - from.row);
  const columns = Math.abs(to.column - from.column);
  const rows = Math.abs(to.row - from.row);
  if (columns !== 0 && rows !== 0 && columns !== rows) {
    return [from, to];
  }
  return Array.from({ length: Math.max(columns, rows) + 1 }, (_, distance) => ({
    column: from.column + columnStep * distance,
    row: from.row + rowStep * distance,
  }));
}

function shortcutTiles(search: Search, { level, line }: Evaluation, droppedIndex: number): Position[] {
  const intended = new Set(line.map(moveKey));
  let state = puzzleFromLevel(level);
  const tiles: Position[] = [];
  for (const move of lineWithoutStep(level, search.steps, droppedIndex) ?? []) {
    const hero = state.heroes.find(({ id }) => id === move.heroId);
    if (hero && !intended.has(moveKey(move))) {
      tiles.push(...tilesBetween(hero.position, move.target));
    }
    state = applyMove(state, move);
  }
  return tiles;
}

function focusFor(search: Search, current: Evaluation): Position[] | undefined {
  const { stage } = current;
  switch (stage.kind) {
    case "stuck":
    case "idleAttack":
      return heroArea(search, current, stage.index);
    case "unneeded":
      return [...shortcutTiles(search, current, stage.index), ...heroArea(search, current, stage.index)];
    case "failed":
      return [...harmingMonsters(current).map(({ position }) => position), ...heroArea(search, current, stage.index)];
    default:
      return undefined;
  }
}

function firstImproving(search: Search, current: Evaluation, setups: Setup[]) {
  let best: Evaluation | undefined;
  for (const setup of setups) {
    if (!isSearching(search)) {
      break;
    }
    const candidate = setup();
    const next = candidate && evaluate(search, candidate, current.run.line);
    if (next && next.score > current.score) {
      return next;
    }
    best = next && (!best || next.score > best.score) ? next : best;
  }
  return best;
}

function probe(search: Search, current: Evaluation, focus: Position[]) {
  const setups = Array.from({ length: PROBES_PER_PROPOSAL }, () => () => mutated(current.raw, search.edits, focus));
  return firstImproving(search, current, setups);
}

function isEarlyWin(stage: Stage) {
  return stage.kind === "unfitted" && stage.reason === REJECTED_RUN.wonEarly;
}

function setUpLastBlow(search: Search, current: Evaluation) {
  const setups = lastBlowSetups(current.raw, search.steps, current.run.line, search.edits);
  const tried = shuffled(search.edits.random, setups).slice(0, PROBES_PER_PROPOSAL);
  return tried.length > 0 ? firstImproving(search, current, tried) : undefined;
}

function setUpHallowedGround(search: Search, current: Evaluation) {
  const setups = hallowedGroundSetups(current.raw, search.steps, current.run.line, search.edits);
  const tried = shuffled(search.edits.random, setups).slice(0, PROBES_PER_PROPOSAL);
  return tried.length > 0 ? firstImproving(search, current, tried) : undefined;
}

function setUpStuckStep(search: Search, current: Evaluation) {
  const setups = stuckStepSetups(current.raw, search.steps, current.run.line, search.edits);
  const prepared = firstImproving(search, current, shuffled(search.edits.random, setups));
  return prepared && prepared.score > current.score ? prepared : undefined;
}

function relocatedForRole(search: Search, current: Evaluation) {
  const { stage, run, raw } = current;
  const stuck = stage.kind === "stuck" ? search.steps[stage.index] : undefined;
  const hero = stuck && run.state.heroes.find(({ heroClass }) => heroClass === stuck.heroClass);
  if (!stuck || !hero || !isPinned(stuck) || actionAvailability(run.state, hero, stuck.actionId) !== "ready") {
    return undefined;
  }
  const places = shuffled(search.edits.random, freePositions(raw)).slice(0, PROBES_PER_PROPOSAL);
  const relocated = firstImproving(
    search,
    current,
    places.map((position) => () => withHeroAt(raw, search.edits, stuck.heroClass, position)),
  );
  return relocated && relocated.score > current.score ? relocated : undefined;
}

function propose(search: Search, current: Evaluation): Evaluation | undefined {
  if (current.stage.kind === "stuck") {
    const prepared = setUpStuckStep(search, current) ?? relocatedForRole(search, current);
    if (prepared) {
      return prepared;
    }
    const repaired = repairs(search, current.raw, current.run).map((level) => evaluate(search, level, current.run.line));
    const best = repaired.reduce<Evaluation | undefined>(
      (chosen, next) => (!chosen || next.score > chosen.score ? next : chosen),
      undefined,
    );
    if (best) {
      return best;
    }
  }
  const lastBlow =
    isEarlyWin(current.stage) && search.edits.random() < LAST_BLOW_CHANCE ? setUpLastBlow(search, current) : undefined;
  if (lastBlow) {
    return lastBlow;
  }
  const hallowed = search.edits.random() < HALLOWED_SETUP_CHANCE ? setUpHallowedGround(search, current) : undefined;
  if (hallowed) {
    return hallowed;
  }
  const focus = focusFor(search, current);
  if (focus && search.edits.random() < TARGETED_CHANCE) {
    return probe(search, current, focus);
  }
  const candidate = mutated(current.raw, search.edits);
  return candidate && evaluate(search, candidate, current.run.line);
}

function isSearching(search: Search) {
  return search.effort.evaluations < search.options.maxAttempts && Date.now() < search.deadline;
}

function freshStart(search: Search): Evaluation {
  const start = withScenery(withHeroes(search.options.base, search.steps, search.edits.random), search.edits);
  const { preferredMoves } = search.options;
  return evaluate(search, start, preferredMoves ? search.steps.map((step) => preferredMoves.get(step)) : []);
}

function kicked(search: Search, from: Evaluation): Evaluation {
  const focus = focusFor(search, from);
  let raw = from.raw;
  for (let edit = 0; edit < KICK_EDITS; edit++) {
    raw = mutated(raw, search.edits, focus) ?? raw;
  }
  return evaluate(search, raw, from.run.line);
}

function fewestSteps({ askedSteps, options }: Search) {
  const padding = options.padWith ? askedSteps - DROPPABLE_BEFORE_PADDING : askedSteps;
  return Math.max(1, Math.min(options.minSteps ?? askedSteps, padding));
}

function canDropSteps(search: Search) {
  return search.steps.length > fewestSteps(search);
}

function canDrop(search: Search, index: number) {
  return canDropSteps(search) && !isPinned(search.steps[index]);
}

function isFinished(search: Search, { stage }: Evaluation) {
  return stage.kind === "solved" || (stage.kind === "unneeded" && canDrop(search, stage.index));
}

function climb(search: Search, first: Evaluation): Evaluation {
  const stallLimit = STALL_PROPOSALS_PER_STEP * search.steps.length;
  let current = first;
  let stale = 0;
  while (!isFinished(search, current) && stale < stallLimit && isSearching(search)) {
    const next = propose(search, current);
    stale = next && next.score > current.score ? 0 : stale + 1;
    current = next && next.score >= current.score ? next : current;
  }
  return current;
}

function stageText(steps: SequenceStep[], { stage, run }: Evaluation) {
  switch (stage.kind) {
    case "stuck":
      return run.outcome === "wonEarly"
        ? `every monster dies before ${describeStep(steps[stage.index])}`
        : `${describeStep(steps[stage.index])}: ${whyStepIsStuck(run.state, steps[stage.index])}`;
    case "failed":
      return `a monster harms a hero during ${describeStep(steps[stage.index])}`;
    case "idleAttack":
      return `${describeStep(steps[stage.index])} hits nothing`;
    case "unneeded":
      return `dropping ${describeStep(steps[stage.index])} still wins`;
    case "unfitted":
    case "motifBroken":
      return stage.reason;
    case "skippable":
      return `${stage.action.heroClass} ${actionName(stage.action, stage.action.actionId)} can be skipped another way`;
    case "solved":
      return "solved";
  }
}

function polish(search: Search, solved: Evaluation): Evaluation {
  const polishing: Search = { ...search, deadline: Infinity };
  let current = solved;
  let interest = interestOf(solved.level, solved.line).score;
  for (let iteration = 0; iteration < POLISH_ITERATIONS; iteration++) {
    const isFocused = polishing.edits.random() < POLISH_FOCUS_CHANCE;
    const candidate = mutated(current.raw, polishing.edits, isFocused ? solutionTiles(current.level, current.line) : undefined);
    const next = candidate && evaluate(polishing, candidate, current.run.line);
    const nextInterest = next?.stage.kind === "solved" ? interestOf(next.level, next.line).score : -Infinity;
    if (next && nextInterest > interest) {
      current = next;
      interest = nextInterest;
    }
  }
  return current;
}

function armedMonsters(level: Level) {
  return puzzleFromLevel(level).monsters.filter(isArmed).length;
}

function withoutSpareTokens(search: Search, solved: Evaluation): Evaluation {
  const { steps, edits } = search;
  let { level, line } = solved;
  let interest = interestOf(level, line).score;
  for (const stack of shuffled(edits.random, spareTokenStacks(level, edits.base))) {
    for (let removed = 0; removed < stack.spare; removed++) {
      const candidate = withOneTokenLess(level, stack);
      const isKept = levelProblems(candidate).length === 0 && armedMonsters(candidate) === armedMonsters(level);
      const sequence = isKept ? checkSequence(candidate, steps) : undefined;
      const candidateInterest = sequence?.line ? interestOf(candidate, sequence.line).score : -Infinity;
      if (!sequence?.line || sequence.unneededSteps.length > 0 || candidateInterest < interest) {
        break;
      }
      level = candidate;
      line = sequence.line;
      interest = candidateInterest;
    }
  }
  const stillNeeded = checkKit(level, steps, line, Date.now() + search.options.kitTimeLimitMs).every(
    ({ needed }) => needed !== false,
  );
  return stillNeeded ? { ...solved, level, line } : solved;
}

function relevantTokenTypes(steps: SequenceStep[]): TokenType[] {
  const types = steps.flatMap(({ actionId }) => {
    const { cost } = ACTION_RULES[actionId];
    return [...(cost ? [cost.type] : []), ...ACTION_TRAITS[actionId].needs];
  });
  return [...new Set([...types, ...GIMMICK_TOKENS])];
}

export function fillOptionsFor(
  base: Level,
  seed: number,
  timeLimitMs: number,
  reshaping: Pick<FillOptions, "minSteps" | "padWith"> = {},
): FillOptions {
  return {
    base,
    seed,
    maxAttempts: Infinity,
    timeLimitMs,
    kitTimeLimitMs: Math.min(timeLimitMs, KIT_TIME_LIMIT_MS),
    ...reshaping,
  };
}

export function commonestRejections({ rejections }: FillResult) {
  return [...rejections].sort(([, first], [, second]) => second - first);
}

function startingPoint(search: Search, elites: Elite[]): { first: Evaluation; elite?: Elite } {
  const elite = search.edits.random() < RESUME_CHANCE ? pick(search.edits.random, elites) : undefined;
  return elite ? { first: kicked(search, elite.evaluation), elite } : { first: freshStart(search) };
}

function withStepDropped(search: Search, best: Evaluation): { search: Search; start: Evaluation } | undefined {
  if (best.stage.kind !== "unneeded" || !canDrop(search, best.stage.index)) {
    return undefined;
  }
  const dropped = best.stage.index;
  const steps = search.steps.filter((_, index) => index !== dropped);
  if (!keepsEveryHero(search.steps, steps) || sequenceProblems(steps).length > 0) {
    return undefined;
  }
  const shorter = { ...search, steps };
  const raw = withHeroes(best.raw, steps, search.edits.random);
  return { search: shorter, start: evaluate(shorter, raw, lineWithoutStep(best.level, search.steps, dropped) ?? []) };
}

type Reshaped = { search: Search; start: Evaluation };

function reshapedTo(search: Search, from: Evaluation, steps: SequenceStep[]): Reshaped {
  const reshaped = { ...search, steps };
  const raw = withHeroes(from.raw, steps, search.edits.random);
  const line = steps.map((step) => {
    const kept = search.steps.indexOf(step);
    return kept === -1 ? undefined : from.line[kept];
  });
  return { search: reshaped, start: evaluate(reshaped, raw, line) };
}

function withStepsAdded(search: Search, solved: Evaluation): Reshaped | undefined {
  const { padWith } = search.options;
  const steps = padWith && paddedSequence(search.edits.random, search.steps, search.askedSteps, padWith);
  return steps ? reshapedTo(search, solved, steps) : undefined;
}

function keepsEveryHero(steps: SequenceStep[], kept: SequenceStep[]) {
  return steps.every(({ heroClass }) => kept.some((step) => step.heroClass === heroClass));
}

function withinLongestLength(search: Search, steps: SequenceStep[], keep: SequenceStep[]) {
  if (steps.length <= search.askedSteps + MAX_EXTRA_STEPS) {
    return steps;
  }
  return shuffled(search.edits.random, steps)
    .filter((step) => !keep.includes(step) && !isPinned(step))
    .map((dropped) => steps.filter((step) => step !== dropped))
    .find((shorter) => keepsEveryHero(steps, shorter) && sequenceProblems(shorter).length === 0);
}

type Wanted = "disarm" | "defend" | "attack" | "swords";

type WantedStep = { kind: Wanted; isHasted: boolean; latestIndex: number; keep: SequenceStep[] };

type WantedReshaped = Reshaped & { kind: Wanted };

const IS_WANTED: Record<Wanted, (step: SequenceStep) => boolean> = {
  disarm: ({ actionId }) => DISARMING_ACTIONS.has(actionId),
  defend: ({ actionId }) => DEFENSIVE_ACTIONS.has(actionId),
  attack: ({ actionId }) => ACTION_TRAITS[actionId].attacks,
  swords: ({ actionId }) => actionId === "windUp",
};

function isShortOfSwords({ stage, run }: Evaluation, steps: SequenceStep[]) {
  if (stage.kind !== "stuck" || run.outcome !== "stuck") {
    return false;
  }
  const { heroClass, actionId } = steps[stage.index];
  const hero = run.state.heroes.find((candidate) => candidate.heroClass === heroClass);
  const isPaidInSwords = ACTION_RULES[actionId].cost?.type === "sword";
  return hero !== undefined && isPaidInSwords && actionAvailability(run.state, hero, actionId) === "cannotPay";
}

function wantedSteps(evaluation: Evaluation, steps: SequenceStep[], hasDisarmed: boolean): WantedStep[] {
  const { stage } = evaluation;
  if (stage.kind === "stuck" && isShortOfSwords(evaluation, steps)) {
    const keep = [steps[stage.index]];
    return [false, true].map((isHasted) => ({ kind: "swords", isHasted, latestIndex: stage.index, keep }));
  }
  if (stage.kind === "failed") {
    const keep = [steps[stage.index]];
    const kinds: Wanted[] = hasDisarmed ? ["defend"] : ["disarm", "defend"];
    return kinds.flatMap((kind) => [false, true].map((isHasted) => ({ kind, isHasted, latestIndex: stage.index, keep })));
  }
  if (isBrokenByLowering(stage)) {
    return [{ kind: "attack", isHasted: false, latestIndex: steps.length, keep: [] }];
  }
  return [];
}

function withWanted(search: Search, best: Evaluation, wanted: WantedStep): Reshaped | undefined {
  const { padWith } = search.options;
  const { random } = search.edits;
  const isWanted = IS_WANTED[wanted.kind];
  const insert = wanted.isHasted ? withRepeatInserted : withStepInserted;
  const inserted = padWith && insert(random, search.steps, padWith, isWanted, wanted.latestIndex);
  const added = inserted ? inserted.filter((step) => !search.steps.includes(step)) : [];
  const steps = inserted && withinLongestLength(search, inserted, [...added, ...wanted.keep]);
  return steps ? reshapedTo(search, best, steps) : undefined;
}

function withWantedStep(search: Search, best: Evaluation, hasDisarmed: boolean): WantedReshaped | undefined {
  for (const wanted of wantedSteps(best, search.steps, hasDisarmed)) {
    const reshaped = withWanted(search, best, wanted);
    if (reshaped) {
      return { ...reshaped, kind: wanted.kind };
    }
  }
  return undefined;
}

function withThreat(search: Search, best: Evaluation): Evaluation | undefined {
  const { stage } = best;
  if (stage.kind !== "unneeded" || !GUARDING_ACTIONS.has(search.steps[stage.index].actionId)) {
    return undefined;
  }
  const setups = threatSetups(best.raw, search.steps, best.run.line, stage.index, search.edits);
  const next = firstImproving(search, best, shuffled(search.edits.random, setups).slice(0, THREAT_PROBES));
  return next && next.score > best.score ? next : undefined;
}

function withBeneficiary(search: Search, best: Evaluation): Reshaped | undefined {
  const { padWith } = search.options;
  if (!padWith || best.stage.kind !== "unneeded") {
    return undefined;
  }
  const support = search.steps[best.stage.index];
  const inserted = withBeneficiaryInserted(search.edits.random, search.steps, padWith, best.stage.index);
  const added = inserted ? inserted.filter((step) => !search.steps.includes(step)) : [];
  const steps = inserted && withinLongestLength(search, inserted, [...added, support]);
  return steps ? reshapedTo(search, best, steps) : undefined;
}

function withHarmerDisarmed(search: Search, best: Evaluation): Evaluation | undefined {
  if (best.stage.kind !== "failed") {
    return undefined;
  }
  const harmers = harmingMonsters(best).map(({ position }) => position);
  const disarmed = editableMonsters(best.raw, search.edits, harmers).reduce(withoutGimmick, best.raw);
  const next = disarmed === best.raw ? undefined : evaluate(search, disarmed, best.run.line);
  return next && next.score > best.score ? next : undefined;
}

function isBrokenByLowering(stage: Stage) {
  return stage.kind === "unfitted" && stage.reason === REJECTED_RUN.stuck;
}

function isZap({ actionId }: SequenceStep) {
  return actionId === "zap";
}

function withZapFinisher(search: Search, best: Evaluation): Reshaped | undefined {
  const { padWith } = search.options;
  const { random } = search.edits;
  const appended =
    padWith && isBrokenByLowering(best.stage) ? withFinisherAppended(random, search.steps, padWith, isZap) : undefined;
  const steps = appended && withinLongestLength(search, appended, appended.slice(search.steps.length));
  const zapper = steps?.at(-1)?.heroClass;
  const chained = zapper && zapChainSetup(best.raw, search.steps, best.run.line, zapper);
  return steps && chained ? reshapedTo(search, { ...best, raw: chained }, steps) : undefined;
}

function withFinisher(search: Search, best: Evaluation): Reshaped | undefined {
  const { padWith } = search.options;
  const appended = padWith && isEarlyWin(best.stage) ? withFinisherAppended(search.edits.random, search.steps, padWith) : undefined;
  const steps = appended && withinLongestLength(search, appended, appended.slice(search.steps.length));
  return steps ? reshapedTo(search, best, steps) : undefined;
}

function withStuckStepSwapped(search: Search, best: Evaluation, stuckClimbs: number): Reshaped | undefined {
  const { padWith } = search.options;
  if (!padWith || best.stage.kind !== "stuck" || stuckClimbs < STUCK_CLIMBS_BEFORE_SWAP) {
    return undefined;
  }
  const stuck = search.steps[best.stage.index];
  if (isPinned(stuck)) {
    return undefined;
  }
  const without = search.steps.filter((step) => step !== stuck);
  const isOther = ({ heroClass, actionId }: SequenceStep) => heroClass !== stuck.heroClass || actionId !== stuck.actionId;
  const swapped = withStepInserted(search.edits.random, without, padWith, isOther, without.length);
  return swapped && keepsEveryHero(search.steps, swapped) ? reshapedTo(search, best, swapped) : undefined;
}

function finished(search: Search, solved: Evaluation) {
  const { level, line } = withoutSpareTokens(search, polish(search, solved));
  return { level, line, steps: search.steps };
}

function withElite(elites: Elite[], evaluation: Evaluation): Elite[] {
  return [...elites, { evaluation, climbs: 1 }]
    .sort((first, second) => second.evaluation.score - first.evaluation.score)
    .slice(0, ELITE_POOL_SIZE);
}

export function fillLevel(steps: SequenceStep[], options: FillOptions): FillResult {
  const problems = sequenceProblems(steps);
  const rejections = new Map<string, number>();
  const reject = (reason: string) => rejections.set(reason, (rejections.get(reason) ?? 0) + 1);
  const edits: Edits = { base: options.base, random: mulberry32(options.seed), tokenTypes: relevantTokenTypes(steps) };
  const asked: Search = {
    steps,
    askedSteps: steps.length,
    options,
    edits,
    deadline: Date.now() + options.timeLimitMs,
    effort: { evaluations: 0 },
  };
  let search = asked;
  let elites: Elite[] = [];
  let reshaped: Evaluation | undefined;
  let reshapes = 0;
  let hasDisarmed = false;
  let stuck = { at: -1, climbs: 0 };
  let shorter: { search: Search; solved: Evaluation } | undefined;
  const switchTo = (next: Search, start?: Evaluation) => {
    search = next;
    reshaped = start;
    elites = [];
    stuck = { at: -1, climbs: 0 };
  };
  const startOver = () => {
    switchTo(asked);
    reshapes = 0;
    hasDisarmed = false;
  };
  while (problems.length === 0 && isSearching(search)) {
    const { first, elite } = reshaped ? { first: reshaped } : startingPoint(search, elites);
    reshaped = undefined;
    const best = climb(search, first);
    if (elite) {
      elite.climbs++;
    }
    if (best.stage.kind === "solved" && search.steps.length >= steps.length) {
      return { ...finished(search, best), problems, attempts: search.effort.evaluations, rejections };
    }
    if (best.stage.kind === "solved") {
      const isAcceptable = search.steps.length >= (options.minSteps ?? steps.length);
      if (isAcceptable && (!shorter || search.steps.length > shorter.search.steps.length)) {
        shorter = { search, solved: best };
      }
      reject(`solved only ${search.steps.length} of ${steps.length} steps`);
      const padded = reshapes < MAX_RESHAPES ? withStepsAdded(search, best) : undefined;
      if (padded) {
        reshapes++;
        hasDisarmed = false;
        switchTo(padded.search, padded.start);
      } else {
        startOver();
      }
      continue;
    }
    const threatened = withThreat(search, best);
    if (threatened) {
      reshaped = threatened;
      continue;
    }
    const supported = reshapes < MAX_RESHAPES ? withBeneficiary(search, best) : undefined;
    if (supported) {
      reshapes++;
      switchTo(supported.search, supported.start);
      continue;
    }
    const dropped = withStepDropped(search, best);
    if (dropped) {
      switchTo(dropped.search, dropped.start);
      continue;
    }
    reject(stageText(search.steps, best));
    if (options.padWith && reshapes >= MAX_RESHAPES) {
      startOver();
      continue;
    }
    const stuckAt = best.stage.kind === "stuck" ? best.stage.index : -1;
    stuck = { at: stuckAt, climbs: stuckAt === stuck.at ? stuck.climbs + 1 : 1 };
    const zapped = withZapFinisher(search, best);
    const inserted: WantedReshaped | undefined = zapped ? undefined : withWantedStep(search, best, hasDisarmed);
    const next = zapped ?? inserted ?? withFinisher(search, best) ?? withStuckStepSwapped(search, best, stuck.climbs);
    if (next) {
      reshapes++;
      if (inserted?.kind === "disarm" || inserted?.kind === "defend") {
        hasDisarmed = inserted.kind === "disarm";
      }
      switchTo(next.search, next.start);
      continue;
    }
    const disarmed = withHarmerDisarmed(search, best);
    if (disarmed) {
      reshaped = disarmed;
      continue;
    }
    if (!elite || best.score > elite.evaluation.score) {
      elites = withElite(elites, best);
    }
    elites = elites.filter(({ climbs }) => climbs < MAX_CLIMBS_PER_ELITE);
  }
  const attempts = search.effort.evaluations;
  return shorter
    ? { ...finished(shorter.search, shorter.solved), problems, attempts, rejections }
    : { steps: search.steps, problems, attempts, rejections };
}
