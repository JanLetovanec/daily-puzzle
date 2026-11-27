import { ACTION_RULES, actionAvailability } from "../actions";
import { allPositions, isOnBoard, step, type Position } from "../board";
import {
  changeTileTokens,
  changeUnitTokens,
  classActionIds,
  hasWall,
  heroAt,
  levelProblems,
  monsterId,
  placedMonsterAt,
  puzzleFromLevel,
  type Level,
  type PlacedMonster,
} from "../level";
import { MAX_MONSTER_HP, MONSTER_TEMPLATES, type MonsterKind } from "../monsters";
import { unitAt, type PuzzleState } from "../puzzle";
import { tokenNeededFor } from "../statuses";
import { TOKEN_INFO, type TokenType } from "../tokens";
import { ACTION_TRAITS, sequenceProblems } from "./feasibility";
import { actionName, applyMove, sameMove, type Move } from "./moves";
import { between, mulberry32, pick, type Random } from "./random";
import { describeStep, stepMoves, type SequenceStep } from "./sequence";
import { checkKit, checkSequence, endOfSequence, type SequenceRun } from "./verify";

export type FillOptions = {
  base: Level;
  seed: number;
  maxMonsters: number;
  maxAttempts: number;
  timeLimitMs: number;
  kitTimeLimitMs: number;
};

export type FillResult = {
  level?: Level;
  line?: Move[];
  problems: string[];
  attempts: number;
  rejections: Map<string, number>;
};

type Candidate = { level: Level; line: Move[] };

const MAX_REPAIRS = 8;
const MAX_FITTING_ROUNDS = 4;
const MAX_RANDOM_WALLS = 2;
const MAX_RANDOM_TILES = 2;
const NEEDED_TOKEN_CHANCE = 0.8;
const KIT_TIME_LIMIT_MS = 20_000;
export const DEFAULT_MAX_MONSTERS = 3;
const MONSTER_KINDS = Object.keys(MONSTER_TEMPLATES) as MonsterKind[];
const TOKEN_TYPES = Object.keys(TOKEN_INFO) as TokenType[];

function isTaken(level: Level, position: Position) {
  return heroAt(level, position) !== undefined || placedMonsterAt(level, position) !== undefined || hasWall(level, position);
}

function freePositions(level: Level) {
  return allPositions().filter((position) => !isTaken(level, position));
}

function rayFrom(origin: Position, direction: Position) {
  const ray: Position[] = [];
  for (let next = step(origin, direction); isOnBoard(next); next = step(next, direction)) {
    ray.push(next);
  }
  return ray;
}

function aRandomMonster(random: Random, position: Position): PlacedMonster {
  const kind = MONSTER_KINDS[between(random, 0, MONSTER_KINDS.length - 1)];
  const gimmickToken = tokenNeededFor(MONSTER_TEMPLATES[kind].gimmick);
  const tokens = gimmickToken ? [{ type: gimmickToken, count: between(random, 1, 2) }] : [];
  return { kind, position, hp: MAX_MONSTER_HP, tokens };
}

function aRandomTokenType(random: Random) {
  return TOKEN_TYPES[between(random, 0, TOKEN_TYPES.length - 1)];
}

function withMonsterAt(level: Level, random: Random, position: Position | undefined): Level | undefined {
  return position ? { ...level, monsters: [...level.monsters, aRandomMonster(random, position)] } : undefined;
}

function withHeroes(level: Level, steps: SequenceStep[], random: Random): Level {
  const heroClasses = [...new Set(steps.map(({ heroClass }) => heroClass))];
  return heroClasses.reduce<Level>((current, heroClass) => {
    const actions = classActionIds(heroClass).filter((id) =>
      steps.some((sequenceStep) => sequenceStep.heroClass === heroClass && sequenceStep.actionId === id),
    );
    if (current.heroes.some((hero) => hero.heroClass === heroClass)) {
      return {
        ...current,
        heroes: current.heroes.map((hero) => (hero.heroClass === heroClass ? { ...hero, actions } : hero)),
      };
    }
    const position = pick(random, freePositions(current));
    const hero = position && { heroClass, position, tokens: [], statuses: [], actions };
    return hero ? { ...current, heroes: [...current.heroes, hero] } : current;
  }, level);
}

function withScenery(level: Level, maxMonsters: number, random: Random): Level {
  let scenery = level;
  if (level.walls.length === 0 && level.tiles.length === 0) {
    for (let walls = between(random, 0, MAX_RANDOM_WALLS); walls > 0; walls--) {
      const position = pick(random, freePositions(scenery));
      scenery = position ? { ...scenery, walls: [...scenery.walls, position] } : scenery;
    }
    for (let tiles = between(random, 0, MAX_RANDOM_TILES); tiles > 0; tiles--) {
      const position = pick(random, freePositions(scenery));
      scenery = position
        ? changeTileTokens(scenery, position, aRandomTokenType(random), between(random, 1, 2))
        : scenery;
    }
  }
  const fewestMonsters = scenery.monsters.length === 0 ? 1 : 0;
  const roomForRepairs = maxMonsters - scenery.monsters.length - 1;
  for (let monsters = between(random, fewestMonsters, Math.max(fewestMonsters, roomForRepairs)); monsters > 0; monsters--) {
    scenery = withMonsterAt(scenery, random, pick(random, freePositions(scenery))) ?? scenery;
  }
  return scenery;
}

function repair(level: Level, { state }: SequenceRun, sequenceStep: SequenceStep, maxMonsters: number, random: Random) {
  const hero = state.heroes.find(({ heroClass }) => heroClass === sequenceStep.heroClass);
  const placedHero = level.heroes.find(({ heroClass }) => heroClass === sequenceStep.heroClass);
  if (!hero || !placedHero) {
    return undefined;
  }
  const availability = actionAvailability(state, hero, sequenceStep.actionId);
  const { cost } = ACTION_RULES[sequenceStep.actionId];
  if (availability === "cannotPay" && cost) {
    const count = cost.count === "all" ? between(random, 1, 2) : cost.count;
    return changeUnitTokens(level, placedHero.position, cost.type, count);
  }
  if (availability === "used" || availability === "failed") {
    return undefined;
  }
  const ray = sequenceStep.direction ? rayFrom(hero.position, sequenceStep.direction) : [hero.position];
  const tokenTile = pick(
    random,
    ray.filter((tile) => !hasWall(level, tile)),
  );
  const monsterTile = pick(
    random,
    ray.filter((tile) => !isTaken(level, tile) && !unitAt(state, tile)),
  );
  const tokenHero = pick(random, level.heroes) ?? placedHero;
  const { needs } = ACTION_TRAITS[sequenceStep.actionId];
  const tokenType = () => (random() < NEEDED_TOKEN_CHANCE ? pick(random, needs) : undefined) ?? aRandomTokenType(random);
  const repairs = [
    () => changeUnitTokens(level, tokenHero.position, tokenType(), 1),
    () => tokenTile && changeTileTokens(level, tokenTile, tokenType(), between(random, 1, 2)),
    () => (level.monsters.length < maxMonsters ? withMonsterAt(level, random, monsterTile) : undefined),
  ];
  return repairs[between(random, 0, repairs.length - 1)]();
}

function playRandomly(start: PuzzleState, steps: SequenceStep[], random: Random): SequenceRun {
  const line: Move[] = [];
  let state = start;
  for (const sequenceStep of steps) {
    const ended = endOfSequence(state, line.length, steps.length);
    const move = ended ? undefined : pick(random, stepMoves(state, sequenceStep));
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
    const isLegal = !ended && stepMoves(state, steps[index]).some((candidate) => sameMove(candidate, move));
    if (!isLegal) {
      return { line: line.slice(0, index), outcome: ended ?? "stuck", state };
    }
    state = applyMove(state, move);
  }
  return { line, outcome: endOfSequence(state, line.length, steps.length) ?? "monstersLeft", state };
}

const REJECTED_RUN: Record<Exclude<SequenceRun["outcome"], "won">, string> = {
  stuck: "lowering monster HP breaks the sequence",
  failed: "a monster harms a hero",
  wonEarly: "every monster dies before the last step",
  monstersLeft: "monsters survive",
};

function fitHitPoints(level: Level, steps: SequenceStep[], line: Move[]): Level | string {
  let fitted = level;
  for (let round = 0; round < MAX_FITTING_ROUNDS; round++) {
    const run = replayLine(puzzleFromLevel(fitted), steps, line);
    if (run.outcome === "won") {
      return fitted;
    }
    if (run.outcome !== "monstersLeft") {
      return REJECTED_RUN[run.outcome];
    }
    const hpLeft = new Map(run.state.monsters.map(({ id, hp }) => [id, hp]));
    fitted = {
      ...fitted,
      monsters: fitted.monsters.flatMap((monster) => {
        const left = hpLeft.get(monsterId(monster));
        if (left === undefined) {
          return [monster];
        }
        const taken = monster.hp - left;
        return taken > 0 ? [{ ...monster, hp: taken }] : [];
      }),
    };
  }
  return REJECTED_RUN.monstersLeft;
}

function tryFill(steps: SequenceStep[], options: FillOptions, random: Random, deadline: number): Candidate | string {
  let level = withScenery(withHeroes(options.base, steps, random), options.maxMonsters, random);
  let run = playRandomly(puzzleFromLevel(level), steps, random);
  for (let repairs = 0; run.outcome === "stuck" && repairs < MAX_REPAIRS; repairs++) {
    level = repair(level, run, steps[run.line.length], options.maxMonsters, random) ?? level;
    run = playRandomly(puzzleFromLevel(level), steps, random);
  }
  if (run.outcome === "stuck") {
    return `${describeStep(steps[run.line.length])} has no target`;
  }
  if (run.outcome !== "monstersLeft" && run.outcome !== "won") {
    return REJECTED_RUN[run.outcome];
  }
  const fitted = fitHitPoints(level, steps, run.line);
  if (typeof fitted === "string") {
    return fitted;
  }
  if (levelProblems(fitted).length > 0) {
    return "the level is invalid";
  }
  const sequence = checkSequence(fitted, steps);
  if (!sequence.line) {
    return "the sequence does not win";
  }
  const [unneededStep] = sequence.unneededSteps;
  if (unneededStep !== undefined) {
    return `dropping ${describeStep(steps[unneededStep])} still wins`;
  }
  const kit = checkKit(fitted, steps, sequence.line, Math.min(deadline, Date.now() + options.kitTimeLimitMs));
  const unneededAction = kit.find(({ needed }) => needed === false);
  if (unneededAction) {
    const { heroClass, actionId } = unneededAction.action;
    return `${heroClass} ${actionName({ heroClass }, actionId)} can be skipped another way`;
  }
  return { level: fitted, line: sequence.line };
}

export function fillOptionsFor(base: Level, seed: number, timeLimitMs: number, maxMonsters = DEFAULT_MAX_MONSTERS) {
  return {
    base,
    seed,
    maxMonsters,
    maxAttempts: Infinity,
    timeLimitMs,
    kitTimeLimitMs: Math.min(timeLimitMs, KIT_TIME_LIMIT_MS),
  };
}

export function commonestRejections({ rejections }: FillResult) {
  return [...rejections].sort(([, first], [, second]) => second - first);
}

export function fillLevel(steps: SequenceStep[], options: FillOptions): FillResult {
  const random = mulberry32(options.seed);
  const deadline = Date.now() + options.timeLimitMs;
  const rejections = new Map<string, number>();
  const problems = sequenceProblems(steps);
  let attempts = 0;
  while (problems.length === 0 && attempts < options.maxAttempts && Date.now() < deadline) {
    attempts++;
    const outcome = tryFill(steps, options, random, deadline);
    if (typeof outcome !== "string") {
      return { ...outcome, problems, attempts, rejections };
    }
    rejections.set(outcome, (rejections.get(outcome) ?? 0) + 1);
  }
  return { problems, attempts, rejections };
}
