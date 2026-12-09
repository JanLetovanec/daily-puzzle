import { DIAGONAL_DIRECTIONS, ROOK_DIRECTIONS, allPositions, pathTo, samePosition, type Position } from "../board";
import { tokensYouHave } from "../costs";
import type { HeroClass } from "../heroes";
import {
  changeTileTokens,
  changeUnitTokens,
  monsterId,
  placedMonsterAt,
  puzzleFromLevel,
  settledLevel,
  type Level,
} from "../level";
import type { MonsterKind } from "../monsters";
import { monsterAt, tokensOnTile, unitAt, type PuzzleState } from "../puzzle";
import { hasStatus } from "../statuses";
import { TOKEN_INFO, countOf, type Token, type TokenType } from "../tokens";
import { freePositions, rayFrom, withMonsterKind, withMonsterMoved, withoutGimmick } from "./boardEdits";
import { ACTION_TRAITS, DEFENSIVE_ACTIONS, PRODUCED_TOKEN, RELOCATING_ACTIONS, neededTokens } from "./feasibility";
import { isReserved, leading, partyActions, poisedTokenBundles, withHero } from "./motifs";
import { tryMove } from "./moves";
import { pick, shuffled, type Random } from "./random";
import { describeStep, roleMoves, type SequenceStep, type StepRole } from "./sequence";

export type SetupOptions = {
  party: HeroClass[];
  used: SequenceStep[];
  reserved: Position[];
  tail: SequenceStep[];
  withheld?: SetupPiece[];
};

export type Setup = { level: Level; steps: SequenceStep[]; depth: number };

export type SetupPiece =
  | { kind: "held"; type: TokenType; heroClass: HeroClass }
  | { kind: "protected"; heroClass: HeroClass }
  | { kind: "token"; type: TokenType; position: Position }
  | { kind: "hero"; heroClass: HeroClass; position: Position }
  | { kind: "monster"; position: Position }
  | { kind: "blocker"; position: Position };

type Context = SetupOptions & {
  root?: SequenceStep;
  withheld: SetupPiece[];
  later: SequenceStep[];
  insertAt: number;
  forced?: SequenceStep;
  piece?: SetupPiece;
  repositions?: boolean;
  verb?: string;
};

export type NeededLink = { level: Level; steps: SequenceStep[]; withheld: SetupPiece[] };

type Link = { level: Level; steps: SequenceStep[]; piece: SetupPiece };

type Node = { step: SequenceStep; depth: number };

export const MAX_SETUP_DEPTH = 4;
const MAX_SETUP_STEPS = 6;
const BRANCH_CHANCE = 0.4;
const RELOCATIONS_TRIED = 6;
const PROVIDER_SPOTS_TRIED = 8;
const LEAD_IN_PAIRS_TRIED = 3;
const BLOCKER_KINDS: MonsterKind[] = ["imp", "ogre"];
const BLOCKER_HP = 1;
const THREAT_KIND: MonsterKind = "imp";

function startOf(level: Level) {
  return puzzleFromLevel(settledLevel(level));
}

export function playedForward(state: PuzzleState, steps: SequenceStep[]): PuzzleState | undefined {
  const [next, ...rest] = steps;
  if (!next) {
    return state;
  }
  for (const move of roleMoves(state, next)) {
    const after = tryMove(state, move);
    const end = after && !after.failure ? playedForward(after, rest) : undefined;
    if (end) {
      return end;
    }
  }
  return undefined;
}

function hasHeroOn(state: PuzzleState, heroClass: HeroClass, position: Position) {
  return state.heroes.some((hero) => hero.heroClass === heroClass && samePosition(hero.position, position));
}

function heroOf(state: PuzzleState, heroClass: HeroClass) {
  return state.heroes.find((hero) => hero.heroClass === heroClass);
}

function supply(state: PuzzleState, piece: SetupPiece) {
  switch (piece.kind) {
    case "held": {
      const hero = heroOf(state, piece.heroClass);
      return hero ? tokensYouHave(state, hero, piece.type) : 0;
    }
    case "protected": {
      const hero = heroOf(state, piece.heroClass);
      return hero && (hasStatus(hero, "blocking") || hasStatus(hero, "blockingArea")) ? 1 : 0;
    }
    case "token":
      return countOf(tokensOnTile(state, piece.position), piece.type);
    case "hero":
      return hasHeroOn(state, piece.heroClass, piece.position) ? 1 : 0;
    case "monster":
      return monsterAt(state, piece.position) ? 1 : 0;
    case "blocker":
      return unitAt(state, piece.position) ? 0 : 1;
  }
}

function isStillWithheld(state: PuzzleState, piece: SetupPiece) {
  switch (piece.kind) {
    case "held":
    case "protected":
    case "token":
      return supply(state, piece) === 0;
    case "hero":
    case "monster":
      return unitAt(state, piece.position) === undefined;
    case "blocker":
      return unitAt(state, piece.position) !== undefined;
  }
}

function tileName({ column, row }: Position) {
  return `${column},${row}`;
}

function pieceName(piece: SetupPiece) {
  switch (piece.kind) {
    case "held":
      return `${TOKEN_INFO[piece.type].name} on the ${piece.heroClass}`;
    case "protected":
      return `the ${piece.heroClass} protected`;
    case "token":
      return `${TOKEN_INFO[piece.type].name} on ${tileName(piece.position)}`;
    case "hero":
      return `the ${piece.heroClass} on ${tileName(piece.position)}`;
    case "monster":
      return `a monster on ${tileName(piece.position)}`;
    case "blocker":
      return `nothing on ${tileName(piece.position)}`;
  }
}

function placeOf(state: PuzzleState, piece: SetupPiece) {
  return piece.kind === "held" || piece.kind === "protected" ? heroOf(state, piece.heroClass)?.position : piece.position;
}

function supplying(piece: SetupPiece, consumer: SequenceStep, verb = "prepares"): StepRole {
  return {
    name: `${verb} ${describeStep(consumer)}: ${pieceName(piece)}`,
    fits: (before, _move, after) => !after.failure && supply(after, piece) > supply(before, piece),
  };
}

function uniquePositions(positions: Position[]) {
  return positions.filter((position, index) => positions.findIndex((other) => samePosition(other, position)) === index);
}

function piecesOf(level: Level, consumer: SequenceStep, atConsumer: PuzzleState, reserved: Position[]): SetupPiece[] {
  const start = startOf(level);
  const hero = atConsumer.heroes.find(({ heroClass }) => heroClass === consumer.heroClass);
  const tokens = neededTokens(consumer.actionId).flatMap((type) => [
    ...atConsumer.heroes.map(({ heroClass }): SetupPiece => ({ kind: "held", type, heroClass })),
    ...allPositions().map((position): SetupPiece => ({ kind: "token", type, position })),
  ]);
  const heroes = atConsumer.heroes.map(({ heroClass, position }): SetupPiece => ({ kind: "hero", heroClass, position }));
  const monsters = atConsumer.monsters.map(({ position }): SetupPiece => ({ kind: "monster", position }));
  const paths = hero ? roleMoves(atConsumer, consumer).flatMap(({ target }) => pathTo(hero.position, target)) : [];
  const blockers = freePositions(level, uniquePositions(paths)).map((position): SetupPiece => ({ kind: "blocker", position }));
  return [...tokens, ...heroes, ...monsters, ...blockers].filter(isWithholdable(start, atConsumer, reserved));
}

function isWithholdable(start: PuzzleState, atConsumer: PuzzleState, reserved: Position[]) {
  return (piece: SetupPiece) => {
    const place = placeOf(start, piece);
    return place !== undefined && !isReserved(reserved)(place) && supply(atConsumer, piece) > 0 && supply(start, piece) > 0;
  };
}

function withoutTileTokens(level: Level, position: Position, type: TokenType) {
  return changeTileTokens(level, position, type, -countOf(tokensOnTile(level, position), type));
}

function withoutHeldTokens(level: Level, heroClass: HeroClass, type: TokenType) {
  const hero = level.heroes.find((placed) => placed.heroClass === heroClass);
  return hero
    ? withoutTileTokens(changeUnitTokens(level, hero.position, type, -countOf(hero.tokens, type)), hero.position, type)
    : level;
}

function withBlocker(random: Random, level: Level, position: Position): Level {
  const kind = pick(random, BLOCKER_KINDS) ?? "imp";
  return { ...level, monsters: [...level.monsters, { kind, position, hp: BLOCKER_HP, tokens: [] }] };
}

function relocations(random: Random, level: Level, from: Position, reserved: Position[]) {
  const reachable = [...ROOK_DIRECTIONS, ...DIAGONAL_DIRECTIONS].flatMap((direction) => rayFrom(from, direction));
  const open = freePositions(level, reachable).filter((position) => !isReserved(reserved)(position));
  return shuffled(random, open).slice(0, RELOCATIONS_TRIED);
}

function withHeroRelocated(level: Level, heroClass: HeroClass, position: Position): Level {
  return {
    ...level,
    heroes: level.heroes.map((hero) => (hero.heroClass === heroClass ? { ...hero, position } : hero)),
  };
}

function withheldBoards(random: Random, level: Level, piece: SetupPiece, reserved: Position[]): Level[] {
  switch (piece.kind) {
    case "protected":
      return [];
    case "held":
      return [withoutHeldTokens(level, piece.heroClass, piece.type)];
    case "token":
      return [withoutTileTokens(level, piece.position, piece.type)];
    case "blocker":
      return [withBlocker(random, level, piece.position)];
    case "hero":
      return relocations(random, level, piece.position, reserved).map((to) =>
        withHeroRelocated(level, piece.heroClass, to),
      );
    case "monster": {
      const monster = placedMonsterAt(level, piece.position);
      return monster
        ? relocations(random, level, piece.position, reserved).map((to) => withMonsterMoved(level, monster, to))
        : [];
    }
  }
}

function providersFor(piece: SetupPiece, { party, used }: Context): SequenceStep[] {
  switch (piece.kind) {
    case "held":
    case "token":
      return partyActions(party, used, (actionId) => PRODUCED_TOKEN[actionId] === piece.type);
    case "hero":
      return [
        ...partyActions([piece.heroClass], used, (actionId) => RELOCATING_ACTIONS.has(actionId)),
        ...partyActions(
          party.filter((heroClass) => heroClass !== piece.heroClass),
          used,
          (actionId) => ACTION_TRAITS[actionId].pushes,
        ),
      ];
    case "monster":
      return partyActions(party, used, (actionId) => ACTION_TRAITS[actionId].pushes);
    case "protected":
      return partyActions(party, used, (actionId) => DEFENSIVE_ACTIONS.has(actionId));
    case "blocker":
      return partyActions(party, used, (actionId) => ACTION_TRAITS[actionId].attacks);
  }
}

function withAction(level: Level, { heroClass, actionId }: SequenceStep): Level {
  return {
    ...level,
    heroes: level.heroes.map((hero) =>
      hero.heroClass === heroClass && !hero.actions.includes(actionId) ? { ...hero, actions: [...hero.actions, actionId] } : hero,
    ),
  };
}

function withTokens(level: Level, position: Position, bundle: Token[]) {
  return bundle.reduce((topped, { type, count }) => changeUnitTokens(topped, position, type, count), level);
}

function providedBoards(random: Random, level: Level, provider: SequenceStep, reserved: Position[]): Level[] {
  const bundles = poisedTokenBundles(provider.actionId);
  const places = shuffled(
    random,
    freePositions(level).filter((position) => !isReserved(reserved)(position)),
  );
  const placed = level.heroes.find(({ heroClass }) => heroClass === provider.heroClass);
  if (!placed) {
    return places.flatMap((position) =>
      bundles.map((tokens) =>
        withHero(level, { heroClass: provider.heroClass, position, tokens, statuses: [], actions: [provider.actionId] }),
      ),
    );
  }
  const armed = withAction(level, provider);
  const moves = isReserved(reserved)(placed.position) ? [] : places.slice(0, PROVIDER_SPOTS_TRIED);
  return [placed.position, ...moves].flatMap((position) =>
    bundles.map((bundle) => withTokens(withHeroRelocated(armed, placed.heroClass, position), position, bundle)),
  );
}

function isSameStep(first: SequenceStep, second: SequenceStep) {
  return first.heroClass === second.heroClass && first.actionId === second.actionId;
}

function chainsFor(random: Random, step: SequenceStep, leadIns: SequenceStep[]) {
  const singles = shuffled(random, leadIns).map((leadIn) => [leading(leadIn, step), step]);
  const pairs = shuffled(
    random,
    leadIns.flatMap((first) => leadIns.filter((second) => second !== first).map((second) => [first, second])),
  )
    .slice(0, LEAD_IN_PAIRS_TRIED)
    .map(([first, second]) => {
      const reaching = leading(second, step);
      return [leading(first, reaching), reaching, step];
    });
  return [[step], ...singles, ...pairs];
}

function isSoundLink(board: Level, inserted: SequenceStep[], { root, withheld, later, insertAt }: Context) {
  const start = startOf(board);
  const timeline = [...later.slice(0, insertAt), ...inserted, ...later.slice(insertAt)];
  return (
    (!root || roleMoves(start, root).length === 0) &&
    withheld.every((piece) => isStillWithheld(start, piece)) &&
    playedForward(start, timeline) !== undefined
  );
}

function suppliedLink(random: Random, level: Level, consumer: SequenceStep, context: Context): Link | undefined {
  const upToConsumer = context.later.slice(0, context.later.indexOf(consumer) + 1);
  const atConsumer = playedForward(startOf(level), upToConsumer.slice(0, -1));
  if (!atConsumer) {
    return undefined;
  }
  const pieces = context.piece
    ? [context.piece].filter(isWithholdable(startOf(level), atConsumer, context.reserved))
    : shuffled(random, piecesOf(level, consumer, atConsumer, context.reserved));
  for (const piece of pieces) {
    const linked = { ...context, withheld: [...context.withheld, piece] };
    for (const lacking of withheldBoards(random, level, piece, context.reserved)) {
      if (playedForward(startOf(lacking), upToConsumer)) {
        continue;
      }
      const providers = providersFor(piece, context).filter(
        (provider) => !context.forced || isSameStep(provider, context.forced),
      );
      for (const provider of shuffled(random, providers)) {
        const step = { ...provider, role: supplying(piece, consumer, context.verb) };
        const leadIns = context.repositions ? leadInsFor(provider, consumer, context.used) : [];
        for (const chain of chainsFor(random, step, leadIns)) {
          const provided = providedBoards(random, lacking, step, context.reserved).find((board) =>
            isSoundLink(board, chain, linked),
          );
          if (provided) {
            return { level: provided, steps: chain, piece };
          }
        }
      }
    }
  }
  return undefined;
}

function branchesAt(random: Random, depth: number) {
  if (depth >= MAX_SETUP_DEPTH) {
    return 0;
  }
  return random() < BRANCH_CHANCE ? 2 : 1;
}

export function setUp(random: Random, level: Level, root: SequenceStep, options: SetupOptions): Setup {
  let current = level;
  const built: Node[] = [];
  const withheld = [...(options.withheld ?? [])];
  const isRootPlayable = playedForward(startOf(level), [root, ...options.tail]) !== undefined;
  const open: Node[] = isRootPlayable ? [{ step: root, depth: 0 }] : [];
  for (let node = open.pop(); node && built.length < MAX_SETUP_STEPS; node = open.pop()) {
    const branches = branchesAt(random, node.depth);
    for (let branch = 0; branch < branches && built.length < MAX_SETUP_STEPS; branch++) {
      const used = [...options.used, root, ...built.map(({ step }) => step)];
      const later = [...built.map(({ step }) => step).reverse(), root, ...options.tail];
      const link = suppliedLink(random, current, node.step, { ...options, root, used, withheld, later, insertAt: 0 });
      if (!link) {
        break;
      }
      const [step] = link.steps;
      current = link.level;
      withheld.push(link.piece);
      const child = { step, depth: node.depth + 1 };
      built.push(child);
      open.push(child);
    }
  }
  return {
    level: current,
    steps: built.map(({ step }) => step).reverse(),
    depth: Math.max(0, ...built.map(({ depth }) => depth)),
  };
}

function leadInsFor(provider: SequenceStep, consumer: SequenceStep, used: SequenceStep[]) {
  const movers = [...new Set([provider.heroClass, consumer.heroClass])];
  return partyActions(movers, [...used, provider], (actionId) => RELOCATING_ACTIONS.has(actionId));
}

export function linkedBefore(
  random: Random,
  level: Level,
  steps: SequenceStep[],
  consumer: SequenceStep,
  provider: SequenceStep,
  { party, used, reserved }: Pick<SetupOptions, "party" | "used" | "reserved">,
): NeededLink | undefined {
  const insertAt = steps.indexOf(consumer);
  const context = { party, used, reserved, tail: [], withheld: [], later: steps, insertAt, forced: provider, repositions: true };
  const link = insertAt === -1 ? undefined : suppliedLink(random, level, consumer, context);
  return link && { level: link.level, steps: link.steps, withheld: [link.piece] };
}

export function liftedBefore(
  random: Random,
  level: Level,
  steps: SequenceStep[],
  consumer: SequenceStep,
  piece: SetupPiece,
  { party, used, reserved, withheld = [] }: Pick<SetupOptions, "party" | "used" | "reserved" | "withheld">,
): NeededLink | undefined {
  const insertAt = steps.indexOf(consumer);
  const context = { party, used, reserved, tail: [], withheld, later: steps, insertAt, piece, repositions: true, verb: "readies" };
  const link = insertAt === -1 ? undefined : suppliedLink(random, level, consumer, context);
  return link && { level: link.level, steps: link.steps, withheld: [link.piece] };
}

function struckMonsters(state: PuzzleState, step: SequenceStep) {
  const struck = roleMoves(state, step).flatMap((move) => {
    const after = tryMove(state, move);
    return state.monsters.flatMap(({ id, hp }) => {
      const left = after?.monsters.find((monster) => monster.id === id)?.hp ?? 0;
      return after && left < hp ? [{ id, left }] : [];
    });
  });
  return struck.filter(({ id }, index) => struck.findIndex((other) => other.id === id) === index);
}

function threatenedBoards(random: Random, level: Level, atConsumer: PuzzleState, consumer: SequenceStep, reserved: Position[]) {
  return struckMonsters(atConsumer, consumer).flatMap(({ id, left }) => {
    const target = level.monsters.find((monster) => monsterId(monster) === id);
    if (!target || isReserved(reserved)(target.position)) {
      return [];
    }
    const disarmed = withoutGimmick(level, target);
    const plain = disarmed.monsters.find(({ position }) => samePosition(position, target.position));
    const armed = plain ? withMonsterKind(disarmed, plain, THREAT_KIND, random) : disarmed;
    const dyingHp = target.hp - left;
    return [
      {
        ...armed,
        monsters: armed.monsters.map((monster) =>
          samePosition(monster.position, target.position) ? { ...monster, hp: dyingHp } : monster,
        ),
      },
    ];
  });
}

export function protectedBefore(
  random: Random,
  level: Level,
  steps: SequenceStep[],
  consumer: SequenceStep,
  provider: SequenceStep,
  { party, used, reserved }: Pick<SetupOptions, "party" | "used" | "reserved">,
): NeededLink | undefined {
  const insertAt = steps.indexOf(consumer);
  const atConsumer = insertAt === -1 ? undefined : playedForward(startOf(level), steps.slice(0, insertAt));
  if (!atConsumer) {
    return undefined;
  }
  const piece: SetupPiece = { kind: "protected", heroClass: consumer.heroClass };
  const step = { ...provider, role: supplying(piece, consumer) };
  const context = { party, used, reserved, tail: [], withheld: [piece], later: steps, insertAt };
  for (const threatened of threatenedBoards(random, level, atConsumer, consumer, reserved)) {
    if (playedForward(startOf(threatened), steps.slice(0, insertAt + 1))) {
      continue;
    }
    for (const chain of chainsFor(random, step, leadInsFor(provider, consumer, used))) {
      const provided = providedBoards(random, threatened, step, reserved).find((board) =>
        isSoundLink(board, chain, context),
      );
      if (provided) {
        return { level: provided, steps: chain, withheld: [piece] };
      }
    }
  }
  return undefined;
}
