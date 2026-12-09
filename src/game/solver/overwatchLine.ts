import { ROOK_DIRECTIONS, allPositions, directionTo, pathTo, samePosition, type Position } from "../board";
import { tokensYouHave } from "../costs";
import { HERO_TEMPLATES, type ActionId, type HeroClass } from "../heroes";
import {
  changeTileTokens,
  emptyLevel,
  monsterId,
  puzzleFromLevel,
  settledLevel,
  type Level,
  type PlacedMonster,
} from "../level";
import { MAX_MONSTER_HP } from "../monsters";
import { tokensOnTile, visibleTiles, type PuzzleState } from "../puzzle";
import { hasStatus } from "../statuses";
import { countOf, opposites } from "../tokens";
import { rayFrom } from "./boardEdits";
import { withoutCrossingShortcut } from "./crossingShortcuts";
import { ACTION_TRAITS, RELOCATING_ACTIONS, PRODUCED_TOKEN, TELEPORTING_ACTIONS, sequenceProblems } from "./feasibility";
import { fitHitPoints, type MotifCheck } from "./fill";
import { paddedSequence } from "./generate";
import { tryMove } from "./moves";
import {
  PROTECTION_RECEIVERS,
  attacksNeedingTokenOf,
  attacksProtectedBy,
  missTally,
  partyActions,
  poisedHero,
  readyHero,
  rolledOutInto,
  rolledOutPlan,
  toolActions,
  worksAtStart,
  type Clears,
  type Gift,
  type GiftedRollout,
  type Missed,
  type MissTally,
  type MotifPlan,
  type PoiseRules,
  type ProblemReport,
  type Rollout,
  type RolloutRules,
  type Tool,
} from "./motifs";
import { between, pick, shuffled, type Random } from "./random";
import { isStepProblem } from "./remedies";
import { MAX_SETUP_DEPTH, liftedBefore, linkedBefore, protectedBefore, setUp, type NeededLink } from "./setups";
import { describeStep, directionName, type SequenceStep, type StepRole } from "./sequence";

export type OverwatchLine = { goblin: Position; goblinId: string; line: Position[]; arrowOnGoblin: boolean };

export type MotifOptions = { heroClasses: HeroClass[]; steps: number; date: string; report?: ProblemReport };

type Fits = NonNullable<StepRole["fits"]>;

type Reason = "monsterBeyond" | "inSight";

const OVERWATCH_TOOLS: Tool[] = ["kill", "push", "disarm", "blind", "cancelTokens", "losBlocking", "protect"];
const REASONS: Reason[] = ["monsterBeyond", "inSight"];
const REASON_ROLES: Record<Reason, string> = {
  monsterBeyond: "attacks a monster beyond the line",
  inSight: "targets the hero who crossed",
};
const ALLY_TARGETING_ACTIONS: ReadonlySet<ActionId> = new Set(["bless", "haste", "ward"]);
const MIN_LINE_LENGTH = 2;
const ARROW_ON_GOBLIN_CHANCE = 0.25;
const KILLABLE_GOBLIN_HP = 1;
const SMALLEST_PARTY = 2;
const LARGEST_PARTY = 3;
const PLAN_ATTEMPTS = 200;
const PLANS_COMPARED = 5;
const RADIANCE_CANCELLERS = opposites("radiance");

function goblinAt(position: Position, hp: number, arrowOnGoblin: boolean): PlacedMonster {
  return { kind: "goblin", position, hp, tokens: arrowOnGoblin ? [{ type: "arrow", count: 1 }] : [] };
}

export function overwatchLineAt(goblin: Position, direction: Position, arrowOnGoblin = false): OverwatchLine {
  const goblinId = monsterId(goblinAt(goblin, MAX_MONSTER_HP, arrowOnGoblin));
  return { goblin, goblinId, line: rayFrom(goblin, direction), arrowOnGoblin };
}

function randomOverwatchLine(random: Random) {
  const placements = allPositions().flatMap((goblin) =>
    ROOK_DIRECTIONS.filter((direction) => rayFrom(goblin, direction).length >= MIN_LINE_LENGTH).map((direction) => ({
      goblin,
      direction,
    })),
  );
  const placement = pick(random, placements);
  return placement && overwatchLineAt(placement.goblin, placement.direction, random() < ARROW_ON_GOBLIN_CHANCE);
}

export function overwatchLineLevel(date: string, motif: OverwatchLine, goblinHp: number): Level {
  const withGoblin = { ...emptyLevel(date), monsters: [goblinAt(motif.goblin, goblinHp, motif.arrowOnGoblin)] };
  const armed = motif.arrowOnGoblin ? withGoblin : changeTileTokens(withGoblin, motif.goblin, "arrow", 1);
  return motif.line.reduce((level, tile) => changeTileTokens(level, tile, "radiance", 1), armed);
}

function withGoblinHp(level: Level, motif: OverwatchLine, hp: number): Level {
  const changed = (monster: PlacedMonster) => (samePosition(monster.position, motif.goblin) ? { ...monster, hp } : monster);
  return { ...level, monsters: level.monsters.map(changed) };
}

function goblinIn(state: PuzzleState, motif: OverwatchLine) {
  return state.monsters.find(({ id }) => id === motif.goblinId);
}

function goblinHp(state: PuzzleState, motif: OverwatchLine) {
  return goblinIn(state, motif)?.hp ?? 0;
}

function isArmed(state: PuzzleState, motif: OverwatchLine) {
  const goblin = goblinIn(state, motif);
  return goblin !== undefined && hasStatus(goblin, "overwatch") && tokensYouHave(state, goblin, "arrow") > 0;
}

function isBlinded(state: PuzzleState, motif: OverwatchLine) {
  const goblin = goblinIn(state, motif);
  return goblin !== undefined && hasStatus(goblin, "blinded");
}

function heroWithId(state: PuzzleState, heroId: string) {
  return state.heroes.find(({ id }) => id === heroId);
}

function isProtected(state: PuzzleState, heroId: string) {
  const hero = heroWithId(state, heroId);
  return hero !== undefined && hasStatus(hero, "blocking");
}

function isOnLine(motif: OverwatchLine) {
  return (position: Position) => motif.line.some((tile) => samePosition(tile, position));
}

function guardedTiles(state: PuzzleState, motif: OverwatchLine) {
  const goblin = goblinIn(state, motif);
  if (!goblin) {
    return [];
  }
  const seen = visibleTiles(state, goblin.position);
  return motif.line.filter(
    (tile) => seen.some((sighted) => samePosition(sighted, tile)) && countOf(tokensOnTile(state, tile), "radiance") > 0,
  );
}

function sightedLineTiles(state: PuzzleState, motif: OverwatchLine) {
  const goblin = goblinIn(state, motif);
  return goblin ? visibleTiles(state, goblin.position).filter(isOnLine(motif)).length : 0;
}

function radiantLineTiles(state: PuzzleState, motif: OverwatchLine) {
  return motif.line.filter((tile) => countOf(tokensOnTile(state, tile), "radiance") > 0).length;
}

export function isLineGuarded(state: PuzzleState, motif: OverwatchLine, crossingHeroId?: string) {
  if (!isArmed(state, motif) || isBlinded(state, motif)) {
    return false;
  }
  if (crossingHeroId !== undefined && isProtected(state, crossingHeroId)) {
    return false;
  }
  return guardedTiles(state, motif).length === motif.line.length;
}

function clearsLine(motif: OverwatchLine, crossingHeroId: string): Clears {
  return (before, after) => isLineGuarded(before, motif, crossingHeroId) && !isLineGuarded(after, motif, crossingHeroId);
}

function goblinPositions(before: PuzzleState, after: PuzzleState, motif: OverwatchLine) {
  const was = goblinIn(before, motif);
  const now = goblinIn(after, motif);
  return was && now ? { was: was.position, now: now.position } : undefined;
}

function hasGoblinMoved(before: PuzzleState, after: PuzzleState, motif: OverwatchLine) {
  const positions = goblinPositions(before, after, motif);
  return positions !== undefined && !samePosition(positions.was, positions.now);
}

function hasGoblinStayed(before: PuzzleState, after: PuzzleState, motif: OverwatchLine) {
  const positions = goblinPositions(before, after, motif);
  return positions !== undefined && samePosition(positions.was, positions.now);
}

function protectsCrosser({ heroClass, actionId }: SequenceStep, crosser: HeroClass) {
  const receiver = PROTECTION_RECEIVERS[actionId];
  return receiver === "anyone" || (receiver === "self" && heroClass === crosser);
}

function cancelsRadiance({ actionId }: SequenceStep) {
  const produced = PRODUCED_TOKEN[actionId];
  return produced !== undefined && RADIANCE_CANCELLERS.includes(produced);
}

function suitsLine(tool: Tool, step: SequenceStep, crosser: HeroClass) {
  switch (tool) {
    case "protect":
      return protectsCrosser(step, crosser);
    case "cancelTokens":
      return cancelsRadiance(step);
    default:
      return true;
  }
}

function toolCandidates(tool: Tool, party: HeroClass[], used: SequenceStep[], crosser: HeroClass) {
  return toolActions(tool, party, used).filter((step) => suitsLine(tool, step, crosser));
}

export function toolFits(tool: Tool, motif: OverwatchLine, crossingHeroId: string): Fits {
  switch (tool) {
    case "kill":
      return (before, _move, after) => goblinHp(after, motif) < goblinHp(before, motif);
    case "push":
      return (before, _move, after) => hasGoblinMoved(before, after, motif);
    case "disarm":
      return (before, _move, after) => isArmed(before, motif) && !isArmed(after, motif) && goblinIn(after, motif) !== undefined;
    case "blind":
      return (before, _move, after) => !isBlinded(before, motif) && isBlinded(after, motif);
    case "cancelTokens":
      return (before, _move, after) => radiantLineTiles(after, motif) < radiantLineTiles(before, motif);
    case "losBlocking":
      return (before, _move, after) =>
        hasGoblinStayed(before, after, motif) && sightedLineTiles(after, motif) < sightedLineTiles(before, motif);
    case "protect":
      return (before, _move, after) => !isProtected(before, crossingHeroId) && isProtected(after, crossingHeroId);
  }
}

export function crossingFits(motif: OverwatchLine, crossingHeroId: string): Fits {
  return (before, move, after) => {
    const from = heroWithId(before, crossingHeroId)?.position;
    const to = heroWithId(after, crossingHeroId)?.position;
    if (from === undefined || to === undefined) {
      return false;
    }
    return TELEPORTING_ACTIONS.has(move.actionId) ? isOnLine(motif)(to) : pathTo(from, to).some(isOnLine(motif));
  };
}

function otherMonstersHp(state: PuzzleState, motif: OverwatchLine) {
  return state.monsters.filter(({ id }) => id !== motif.goblinId).reduce((total, { hp }) => total + hp, 0);
}

function reasonCandidates(reason: Reason, crosser: HeroClass, party: HeroClass[], used: SequenceStep[]) {
  return reason === "monsterBeyond"
    ? partyActions([crosser], used, (actionId) => ACTION_TRAITS[actionId].attacks)
    : partyActions(
        party.filter((heroClass) => heroClass !== crosser),
        used,
        (actionId) => ALLY_TARGETING_ACTIONS.has(actionId),
      );
}

export function possibleCrossers(party: HeroClass[]) {
  return party.filter(
    (crosser) =>
      partyActions([crosser], [], (actionId) => RELOCATING_ACTIONS.has(actionId)).length > 0 &&
      REASONS.some((reason) => reasonCandidates(reason, crosser, party, []).length > 0),
  );
}

function reasonFits(reason: Reason, motif: OverwatchLine, crossingHeroId: string): Fits {
  if (reason === "monsterBeyond") {
    return (before, _move, after) => otherMonstersHp(after, motif) < otherMonstersHp(before, motif);
  }
  return (before, move, after) => {
    const crossed = heroWithId(before, crossingHeroId);
    const reached = heroWithId(after, crossingHeroId);
    if (!crossed || !reached) {
      return false;
    }
    const isBlessed = tokensYouHave(after, reached, "radiance") > tokensYouHave(before, crossed, "radiance");
    const keepsLineAsItWas = lineRadiance(after, motif) <= lineRadiance(before, motif);
    return (samePosition(move.target, crossed.position) || isBlessed) && keepsLineAsItWas;
  };
}

function reasonStep(random: Random, motif: OverwatchLine, crosser: HeroClass, party: HeroClass[], used: SequenceStep[]) {
  const reason = pick(
    random,
    REASONS.filter((candidate) => reasonCandidates(candidate, crosser, party, used).length > 0),
  );
  const action = reason && pick(random, reasonCandidates(reason, crosser, party, used));
  const fits = reason && reasonFits(reason, motif, HERO_TEMPLATES[crosser].id);
  return reason && action && { reason, step: { ...action, role: { name: REASON_ROLES[reason], fits } } };
}

function randomParty(random: Random, heroClasses: HeroClass[]) {
  const largest = Math.min(LARGEST_PARTY, heroClasses.length);
  const smallest = Math.min(SMALLEST_PARTY, largest);
  return shuffled(random, heroClasses).slice(0, between(random, smallest, largest));
}

function withAttackLast(random: Random, steps: SequenceStep[]) {
  const ordered = shuffled(random, steps);
  const attack = ordered.findLast(({ actionId }) => ACTION_TRAITS[actionId].attacks);
  return attack ? [...ordered.filter((step) => step !== attack), attack] : ordered;
}

function motifCheck(motif: OverwatchLine, crossingHeroId: string, fake: SequenceStep, real: SequenceStep): MotifCheck {
  const clears = clearsLine(motif, crossingHeroId);
  const lineProblem = (start: PuzzleState) => (isLineGuarded(start, motif) ? undefined : "the Overwatch line is broken");
  return {
    brokenAtStart: (level) => lineProblem(puzzleFromLevel(level)),
    brokenWhenSolved: (level) => {
      const start = puzzleFromLevel(level);
      if (!worksAtStart(start, fake, clears)) {
        return lineProblem(start) ?? `the fake ${describeStep(fake)} does not clear the line at the start`;
      }
      return worksAtStart(start, real, clears) ? `the real ${describeStep(real)} already clears the line at the start` : undefined;
    },
  };
}

function plannedTool(random: Random, party: HeroClass[], used: SequenceStep[], crosser: HeroClass) {
  const usable = OVERWATCH_TOOLS.filter((tool) => toolCandidates(tool, party, used, crosser).length > 0);
  const tool = pick(random, usable);
  const step = tool && pick(random, toolCandidates(tool, party, used, crosser));
  return tool && step ? { tool, step } : undefined;
}

type FakeBinding = { kind: "token" | "protect"; attack: SequenceStep };

type CoreChecks = { isRolledOut: (rollout: Rollout) => boolean; isSound: (level: Level) => boolean; liftMissed?: Missed };

type LiftOptions = Pick<FakeNeed, "party" | "used" | "reserved"> & { isSound: (level: Level) => boolean; missed?: Missed };

type FakeNeed = {
  fake: SequenceStep;
  fakeTool: Tool;
  needing: SequenceStep | undefined;
  protects: boolean;
  party: HeroClass[];
  used: SequenceStep[];
  reserved: Position[];
};

function fakeBinding(random: Random, fake: SequenceStep, party: HeroClass[], used: SequenceStep[]): FakeBinding | undefined {
  const spending = pick(random, attacksNeedingTokenOf(fake, party, used));
  if (spending) {
    return { kind: "token", attack: spending };
  }
  const shielded = pick(random, attacksProtectedBy(fake, party, used));
  return shielded && { kind: "protect", attack: shielded };
}

function lineRadiance(state: PuzzleState, motif: OverwatchLine) {
  return motif.line.reduce((total, position) => total + countOf(tokensOnTile(state, position), "radiance"), 0);
}

type CrossingRule = (before: PuzzleState, after: PuzzleState) => boolean;

function keepsLineRadiance(motif: OverwatchLine): CrossingRule {
  return (before, after) => lineRadiance(after, motif) >= lineRadiance(before, motif);
}

function keepsCrosserDarkness(crosser: HeroClass): CrossingRule {
  return (before, after) => {
    const [held, kept] = [before, after].map((state) => state.heroes.find(({ heroClass }) => heroClass === crosser));
    return (
      held !== undefined &&
      kept !== undefined &&
      RADIANCE_CANCELLERS.every((type) => countOf(kept.tokens, type) >= countOf(held.tokens, type))
    );
  };
}

function crossingRuleFor(tool: Tool, motif: OverwatchLine, crosser: HeroClass) {
  return tool === "cancelTokens" ? keepsCrosserDarkness(crosser) : keepsLineRadiance(motif);
}

function crossingFollows(rule: CrossingRule, { level, line }: Rollout, steps: SequenceStep[], crossing: SequenceStep) {
  const at = steps.indexOf(crossing);
  const crossingMove = line[at];
  if (!crossingMove) {
    return true;
  }
  const beforeCrossing = line
    .slice(0, at)
    .reduce<PuzzleState | undefined>((state, move) => state && tryMove(state, move), puzzleFromLevel(settledLevel(level)));
  const afterCrossing = beforeCrossing && tryMove(beforeCrossing, crossingMove);
  return beforeCrossing !== undefined && afterCrossing !== undefined && rule(beforeCrossing, afterCrossing);
}

function coreWithFakeNeeded(
  random: Random,
  poisedCore: Level,
  steps: SequenceStep[],
  rules: RolloutRules,
  { isRolledOut, isSound, liftMissed }: CoreChecks,
  { fake, fakeTool, needing, protects, ...options }: FakeNeed,
) {
  const neededLink = protects ? protectedBefore : linkedBefore;
  const fakeNeeded = ({ level, steps }: GiftedRollout): NeededLink | undefined => {
    if (!needing) {
      return { level, steps, withheld: [] };
    }
    const link = neededLink(random, level, steps, needing, fake, { ...options, used: [...options.used, ...steps] });
    if (!link) {
      rules.report?.(`the fake's ${protects ? "protection" : "token"} cannot be made needed later`, needing);
      return undefined;
    }
    const at = steps.indexOf(needing);
    const named = link.steps.map((step) =>
      isSameStepAs(fake)(step) ? { ...step, role: { ...step.role, name: `the fake ${fakeTool}, needed later: ${step.role?.name}` } } : step,
    );
    return { level: link.level, steps: [...steps.slice(0, at), ...named, ...steps.slice(at)], withheld: link.withheld };
  };
  const linked = (rollout: GiftedRollout) => {
    const needed = isRolledOut(rollout) ? fakeNeeded(rollout) : undefined;
    const liftable = rollout.gifts.filter(({ consumer }) => consumer !== rollout.steps[0]);
    return needed && liftedGifts(random, needed, liftable, { ...options, isSound, missed: liftMissed });
  };
  return rolledOutInto(random, poisedCore, steps, rules, linked);
}

function liftedGifts(random: Random, core: NeededLink, gifts: Gift[], { isSound, missed, used, ...options }: LiftOptions) {
  return shuffled(random, gifts).reduce((current, { piece, consumer }) => {
    const withheld = current.withheld;
    const link = liftedBefore(random, current.level, current.steps, consumer, piece, {
      ...options,
      used: [...used, ...current.steps],
      withheld,
    });
    if (!link || !isSound(link.level)) {
      missed?.(`its gifted ${piece.kind} cannot become a hero step`, consumer);
      return current;
    }
    const at = current.steps.indexOf(consumer);
    const steps = [...current.steps.slice(0, at), ...link.steps, ...current.steps.slice(at)];
    return { level: link.level, steps, withheld: [...withheld, ...link.withheld] };
  }, core);
}

function isSameStepAs({ heroClass, actionId }: SequenceStep) {
  return (step: SequenceStep) => step.heroClass === heroClass && step.actionId === actionId;
}

function withCrosserReady(random: Random, level: Level, crossing: SequenceStep, rules: PoiseRules) {
  return level.heroes.some(({ heroClass }) => heroClass === crossing.heroClass) ? level : readyHero(random, level, crossing, rules);
}

function heroPositions(level: Level, heroClass: HeroClass) {
  return level.heroes.filter((hero) => hero.heroClass === heroClass).map(({ position }) => position);
}

function accepted(problem: string | undefined, missed: Missed | undefined) {
  if (problem !== undefined) {
    missed?.(problem);
  }
  return problem === undefined;
}

function aPlan(random: Random, { heroClasses, steps: length, date, report }: MotifOptions): MotifPlan | undefined {
  const ended = (stage: string, why: string, step?: SequenceStep) => {
    report?.({ stage, why, step, final: true });
    return undefined;
  };
  const retried =
    (stage: string): Missed =>
    (why, step) =>
      report?.({ stage, why, step, final: false });
  const tallied = (stage: string) => (report ? missTally(retried(stage)) : undefined);
  const exhausted = (stage: string, misses: MissTally | undefined) => {
    const mostly = misses?.mostly();
    return ended(stage, `no rollout stays sound${mostly ? `, mostly: ${mostly.why}` : ""}`, mostly?.step);
  };
  const party = randomParty(random, heroClasses);
  const motif = randomOverwatchLine(random);
  const crosser = pick(random, possibleCrossers(party));
  if (!motif || !crosser) {
    return ended("party", motif ? "nobody in the party can cross the line" : "no room for an Overwatch line");
  }
  const crossingHeroId = HERO_TEMPLATES[crosser].id;
  const movement = pick(random, partyActions([crosser], [], (actionId) => RELOCATING_ACTIONS.has(actionId)));
  if (!movement) {
    return ended("party", "the crosser cannot relocate");
  }
  const crossing = { ...movement, role: { name: "crosses the line", fits: crossingFits(motif, crossingHeroId) } };
  const chosenReason = reasonStep(random, motif, crosser, party, [crossing]);
  const real = chosenReason && plannedTool(random, party, [crossing, chosenReason.step], crosser);
  if (!chosenReason || !real) {
    return ended("party", chosenReason ? "no tool left for the real step" : "no reason to cross the line");
  }
  const { reason, step: because } = chosenReason;
  const realStep = {
    ...real.step,
    role: { name: `${real.tool} the Goblin's line`, fits: toolFits(real.tool, motif, crossingHeroId) },
  };
  const used = [crossing, because, realStep];
  const crossingLeadIns = partyActions([crosser], used, (actionId) => RELOCATING_ACTIONS.has(actionId));
  const testBase = overwatchLineLevel(date, motif, KILLABLE_GOBLIN_HP);
  const reserved = [motif.goblin, ...motif.line];
  const clears = clearsLine(motif, crossingHeroId);
  const crossingRule = crossingRuleFor(real.tool, motif, crosser);
  const fakeTools = shuffled(
    random,
    OVERWATCH_TOOLS.filter((tool) => tool !== real.tool),
  );
  for (const fakeTool of fakeTools) {
    const fakes = toolCandidates(fakeTool, party, used, crosser).filter(({ heroClass }) => heroClass !== real.step.heroClass);
    for (const candidate of shuffled(random, fakes)) {
      const fake = { ...candidate, role: { name: `${fakeTool} at the start`, fits: toolFits(fakeTool, motif, crossingHeroId) } };
      const alsoReady = candidate.heroClass === crosser ? [crossing] : [];
      const poised = poisedHero(random, testBase, fake, clears, { reserved, alsoReady, party, leadIns: crossingLeadIns });
      if (isStepProblem(poised)) {
        retried("fake")(`no spot works: ${poised.why}`, fake);
        continue;
      }
      const startingHp = real.tool === "kill" ? KILLABLE_GOBLIN_HP : MAX_MONSTER_HP;
      const withFake = withGoblinHp(poised, motif, startingHp);
      const binding = fakeBinding(random, candidate, party, used);
      const unboundFake = { ...candidate, role: { name: `the fake ${fakeTool}, needed later` } };
      const killsWithBinding = binding?.kind === "token" && real.tool !== "kill";
      const notKillers = [...used, unboundFake, ...(binding ? [binding.attack] : [])];
      const killerPool = partyActions(party, notKillers, (actionId) => ACTION_TRAITS[actionId].attacks);
      const killer = real.tool === "kill" ? undefined : killsWithBinding ? binding.attack : pick(random, killerPool);
      if (real.tool !== "kill" && !killer) {
        return ended("killer", "no attack left to kill the Goblin");
      }
      const kill = killer && { ...killer, role: { name: "kills the Goblin", fits: toolFits("kill", motif, crossingHeroId) } };
      const attacksAnother =
        binding && !killsWithBinding
          ? { ...binding.attack, role: { name: "attacks another monster", fits: reasonFits("monsterBeyond", motif, crossingHeroId) } }
          : undefined;
      const needing = killsWithBinding ? kill : attacksAnother;
      const lateSteps = [because, ...(needing ? [] : [unboundFake]), ...[kill, attacksAnother].filter((step) => step !== undefined)];
      const afterCrossing = withAttackLast(random, lateSteps);
      const realAlsoReady = real.step.heroClass === crosser ? [crossing] : [];
      const poisedReal = poisedHero(random, withFake, realStep, clears, {
        reserved,
        alsoReady: realAlsoReady,
        party,
        leadIns: crossingLeadIns,
      });
      if (isStepProblem(poisedReal)) {
        return ended("real", `no spot works: ${poisedReal.why}`, realStep);
      }
      const poisedCore = withCrosserReady(random, poisedReal, crossing, { reserved, party });
      if (isStepProblem(poisedCore)) {
        return ended("crosser", `no spot works: ${poisedCore.why}`, crossing);
      }
      const motifProblem = (level: Level) => {
        if (!isLineGuarded(puzzleFromLevel(settledLevel(level)), motif)) {
          return "the line is not guarded at the start";
        }
        const killableStart = puzzleFromLevel(settledLevel(withGoblinHp(level, motif, KILLABLE_GOBLIN_HP)));
        return worksAtStart(killableStart, fake, clears) ? undefined : "the fake no longer clears the line at the start";
      };
      const staysSound = (rollout: Rollout, steps: SequenceStep[]) => crossingFollows(crossingRule, rollout, steps, crossing);
      const coreMisses = tallied("core");
      const repositioning = { party, used: [...notKillers, ...afterCrossing] };
      const coreRules = { reserved, staysSound, report: coreMisses?.missed, repositioning };
      const coreSteps = [realStep, crossing, ...afterCrossing];
      const coreChecks = {
        isRolledOut: ({ level }: Rollout) => accepted(motifProblem(level), coreMisses?.missed),
        isSound: (level: Level) => motifProblem(level) === undefined,
        liftMissed: retried("lift"),
      };
      const setupReserved = [...reserved, ...heroPositions(withFake, candidate.heroClass)];
      const core = coreWithFakeNeeded(random, poisedCore, coreSteps, coreRules, coreChecks, {
        fake: candidate,
        fakeTool,
        needing,
        protects: binding?.kind === "protect",
        party,
        used: [...used, ...afterCrossing],
        reserved: setupReserved,
      });
      if (!core) {
        return exhausted("core", coreMisses);
      }
      const tail = core.steps.slice(1);
      const setup = setUp(random, core.level, realStep, {
        party,
        used: [...used, ...tail],
        reserved: setupReserved,
        tail,
        withheld: core.withheld,
      });
      const planned = [...setup.steps, realStep, ...tail];
      if (setup.steps.length === 0) {
        return ended("setup", "nothing the real step needs can be withheld and provided");
      }
      const [sequenceProblem] = sequenceProblems(planned);
      if (sequenceProblem) {
        return ended("sequence", sequenceProblem);
      }
      const planProblem =
        (steps: SequenceStep[]) =>
        ({ level, line }: Rollout) => {
          const start = settledLevel(level);
          if (worksAtStart(puzzleFromLevel(start), realStep, clears)) {
            return "the real step works without its setup";
          }
          const fitted = fitHitPoints(start, steps, line);
          return typeof fitted === "string" ? `fitting HP fails: ${fitted}` : undefined;
        };
      const isPlanSound = (steps: SequenceStep[]) => (rollout: Rollout) =>
        motifProblem(rollout.level) === undefined && planProblem(steps)(rollout) === undefined;
      const planMisses = tallied("plan");
      const planRules = { reserved, staysSound, report: planMisses?.missed };
      const isPlanRolledOut = (rollout: Rollout) =>
        accepted(motifProblem(rollout.level) ?? planProblem(planned)(rollout), planMisses?.missed);
      const rollout = rolledOutPlan(random, setup.level, planned, planRules, isPlanRolledOut);
      if (!rollout) {
        return exhausted("plan", planMisses);
      }
      const rerolled = (level: Level, steps: SequenceStep[]) => {
        const again = sequenceProblems(steps).length === 0 && rolledOutPlan(random, level, steps, { reserved, staysSound }, isPlanSound(steps));
        return again ? { level: again.level, steps, line: again.line } : undefined;
      };
      const unshortcut = withoutCrossingShortcut(
        { level: rollout.level, steps: planned, line: rollout.line },
        {
          random,
          motif,
          real: realStep,
          crossing,
          reasonAttack: reason === "monsterBeyond" ? because : undefined,
          reserved: setupReserved,
          isSound: ({ level, steps, line }) => isPlanSound(steps)({ level, line }),
          rerolled,
          missed: retried("shortcut"),
        },
      );
      const final = unshortcut.planned;
      const summary = [
        `Overwatch line ${directionName(directionTo(motif.goblin, motif.line[0]))} of ${motif.goblin.column},${motif.goblin.row}`,
        `${crosser} crosses (${reason})`,
        `real ${real.tool}: ${describeStep(realStep)}`,
        `setup of depth ${setup.depth}: ${setup.steps.map((step) => `${describeStep(step)} (${step.role?.name})`).join(", ")}`,
        `fake ${fakeTool}: ${describeStep(fake)}, ${tail.find(isSameStepAs(fake))?.role?.name ?? "never used later"}`,
        ...unshortcut.fixes.map((fix) => `shortcut fixed: ${fix}`),
      ].join("; ");
      return {
        base: final.level,
        steps: paddedSequence(random, final.steps, Math.max(length, final.steps.length), party) ?? final.steps,
        preferredMoves: new Map(final.steps.map((step, index) => [step, final.line[index]])),
        party,
        check: motifCheck(motif, crossingHeroId, fake, realStep),
        summary,
        depth: setup.depth,
        needsRealStep: unshortcut.unfixed === undefined,
      };
    }
  }
  return ended("fake", "no fake can be poised");
}

function isBetterPlan(plan: MotifPlan, than: MotifPlan | undefined) {
  if (!than) {
    return true;
  }
  return plan.needsRealStep === than.needsRealStep ? plan.depth > than.depth : plan.needsRealStep;
}

export function overwatchLinePlan(random: Random, options: MotifOptions): MotifPlan | undefined {
  let best: MotifPlan | undefined;
  let compared = 0;
  for (let attempt = 0; attempt < PLAN_ATTEMPTS && compared < PLANS_COMPARED; attempt++) {
    const plan = aPlan(random, options);
    if (!plan) {
      continue;
    }
    compared++;
    best = isBetterPlan(plan, best) ? plan : best;
    if (plan.needsRealStep && plan.depth >= MAX_SETUP_DEPTH) {
      break;
    }
  }
  return best;
}
