import { allPositions, distanceBetween, isOnBoard, samePosition, step, type Position } from "../board";
import {
  changeTileTokens,
  changeUnitTokens,
  classActionIds,
  hasWall,
  heroAt,
  placedMonsterAt,
  type Level,
  type PlacedMonster,
} from "../level";
import { MAX_MONSTER_HP, MONSTER_TEMPLATES, type MonsterKind } from "../monsters";
import { setTileTokens, tokensOnTile } from "../puzzle";
import { tokenNeededFor } from "../statuses";
import { TOKEN_INFO, countOf, type Token, type TokenType } from "../tokens";
import { between, pick, type Random } from "./random";
import { heroesIn, type SequenceStep } from "./sequence";

export type Edits = { base: Level; random: Random; tokenTypes: TokenType[] };

export type TokenStack = { onUnit: boolean; position: Position; type: TokenType; spare: number };

type Mutation = (level: Level, edits: Edits, focus: Position[]) => Level | undefined;

const MAX_RANDOM_WALLS = 2;
const MAX_RANDOM_TILES = 4;
const MAX_SCENERY_MONSTERS = 2;
const HERO_TOKEN_BUDGET = 1;
const UNIT_TOKEN_CHANCE = 0.2;
const NEARBY_RADIUS = 2;
// The generator has no motifs for the Bat, Shaman or Poison Toad yet, so it only places the first four kinds.
export const MONSTER_KINDS: MonsterKind[] = ["rat", "goblin", "imp", "ogre"];
const TOKEN_TYPES = Object.keys(TOKEN_INFO) as TokenType[];

export function isTaken(level: Level, position: Position) {
  return heroAt(level, position) !== undefined || placedMonsterAt(level, position) !== undefined || hasWall(level, position);
}

export function freePositions(level: Level, among = allPositions()) {
  return among.filter((position) => !isTaken(level, position));
}

function isIn(positions: Position[], position: Position) {
  return positions.some((candidate) => samePosition(candidate, position));
}

function isFixed({ base }: Edits, position: Position) {
  return isTaken(base, position);
}

export function rayFrom(origin: Position, direction: Position) {
  const ray: Position[] = [];
  for (let next = step(origin, direction); isOnBoard(next); next = step(next, direction)) {
    ray.push(next);
  }
  return ray;
}

export function nearbyTiles(origin: Position, direction?: Position) {
  const nearby = allPositions().filter((position) => distanceBetween(origin, position) <= NEARBY_RADIUS);
  const ray = direction ? rayFrom(origin, direction) : [];
  return [...nearby, ...ray.filter((position) => !isIn(nearby, position))];
}

export function aRandomTokenType(random: Random) {
  return TOKEN_TYPES[between(random, 0, TOKEN_TYPES.length - 1)];
}

function aRelevantTokenType({ random, tokenTypes }: Edits) {
  return pick(random, tokenTypes) ?? aRandomTokenType(random);
}

function gimmickTokenOf(kind: MonsterKind) {
  return tokenNeededFor(MONSTER_TEMPLATES[kind].gimmick);
}

function withGimmickUnder(level: Level, kind: MonsterKind, position: Position, random: Random) {
  const gimmickToken = gimmickTokenOf(kind);
  return gimmickToken ? changeTileTokens(level, position, gimmickToken, between(random, 1, 2)) : level;
}

export function withMonsterAt(
  level: Level,
  { random }: Edits,
  position: Position | undefined,
  kind = MONSTER_KINDS[between(random, 0, MONSTER_KINDS.length - 1)],
) {
  if (!position) {
    return undefined;
  }
  const monster: PlacedMonster = { kind, position, hp: MAX_MONSTER_HP, tokens: [] };
  return withGimmickUnder({ ...level, monsters: [...level.monsters, monster] }, kind, position, random);
}

export function withoutGimmick(level: Level, monster: PlacedMonster) {
  const token = gimmickTokenOf(monster.kind);
  if (!token) {
    return level;
  }
  const onTile = countOf(tokensOnTile(level, monster.position), token);
  const onMonster = countOf(monster.tokens, token);
  return changeUnitTokens(changeTileTokens(level, monster.position, token, -onTile), monster.position, token, -onMonster);
}

export function withMonsterMoved(level: Level, monster: PlacedMonster, position: Position): Level {
  const moved = {
    ...level,
    monsters: level.monsters.map((other) => (other === monster ? { ...monster, position } : other)),
  };
  const gimmickToken = gimmickTokenOf(monster.kind);
  const carried = gimmickToken ? countOf(tokensOnTile(level, monster.position), gimmickToken) : 0;
  return gimmickToken && carried > 0
    ? changeTileTokens(changeTileTokens(moved, monster.position, gimmickToken, -carried), position, gimmickToken, carried)
    : moved;
}

function tokenTotal(tokens: Token[]) {
  return tokens.reduce((total, { count }) => total + count, 0);
}

export function withHeroTokens(
  level: Level,
  edits: Edits,
  position: Position,
  type: TokenType,
  amount: number,
  budget = HERO_TOKEN_BUDGET,
) {
  const hero = heroAt(level, position);
  const extra = hero ? tokenTotal(hero.tokens) - tokenTotal(heroAt(edits.base, position)?.tokens ?? []) : 0;
  return hero && extra + amount <= budget ? changeUnitTokens(level, position, type, amount) : undefined;
}

export function withHeroes(level: Level, steps: SequenceStep[], random: Random): Level {
  return heroesIn(steps).reduce<Level>((current, heroClass) => {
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

export function withScenery(level: Level, edits: Edits): Level {
  const { random } = edits;
  let scenery = level;
  if (level.walls.length === 0 && level.tiles.length === 0) {
    for (let walls = between(random, 0, MAX_RANDOM_WALLS); walls > 0; walls--) {
      scenery = addWall(scenery, edits, allPositions()) ?? scenery;
    }
    for (let tiles = between(random, 1, MAX_RANDOM_TILES); tiles > 0; tiles--) {
      const position = pick(random, freePositions(scenery));
      const type = random() < 0.5 ? aRelevantTokenType(edits) : aRandomTokenType(random);
      scenery = position ? changeTileTokens(scenery, position, type, between(random, 1, 2)) : scenery;
    }
  }
  const fewest = scenery.monsters.length === 0 ? 1 : 0;
  for (let monsters = between(random, fewest, MAX_SCENERY_MONSTERS); monsters > 0; monsters--) {
    scenery = withMonsterAt(scenery, edits, pick(random, freePositions(scenery))) ?? scenery;
  }
  return scenery;
}

export function withHeroAt(level: Level, edits: Edits, heroClass: string, position: Position | undefined) {
  const hero = level.heroes.find((candidate) => candidate.heroClass === heroClass);
  if (!hero || !position || isFixed(edits, hero.position)) {
    return undefined;
  }
  return { ...level, heroes: level.heroes.map((other) => (other === hero ? { ...hero, position } : other)) };
}

export function withHeroMoved(level: Level, edits: Edits, heroClass: string) {
  return withHeroAt(level, edits, heroClass, pick(edits.random, freePositions(level)));
}

function unitTokens(level: Level, position: Position): Token[] {
  return [...level.heroes, ...level.monsters].find((unit) => samePosition(unit.position, position))?.tokens ?? [];
}

function stacksOf(level: Level) {
  return [
    ...level.tiles.flatMap(({ position, tokens }) => tokens.map(({ type, count }) => ({ onUnit: false, position, type, count }))),
    ...[...level.heroes, ...level.monsters].flatMap(({ position, tokens }) =>
      tokens.map(({ type, count }) => ({ onUnit: true, position, type, count })),
    ),
  ];
}

export function spareTokenStacks(level: Level, base: Level): TokenStack[] {
  return stacksOf(level).flatMap(({ onUnit, position, type, count }) => {
    const kept = countOf(onUnit ? unitTokens(base, position) : tokensOnTile(base, position), type);
    return count > kept ? [{ onUnit, position, type, spare: count - kept }] : [];
  });
}

export function withOneTokenLess(level: Level, { onUnit, position, type }: TokenStack) {
  return onUnit ? changeUnitTokens(level, position, type, -1) : changeTileTokens(level, position, type, -1);
}

const addMonster: Mutation = (level, edits, focus) =>
  withMonsterAt(level, edits, pick(edits.random, freePositions(level, focus)));

const removeMonster: Mutation = (level, edits, focus) => {
  const monster = pick(edits.random, editableMonsters(level, edits, focus));
  return monster && { ...level, monsters: level.monsters.filter((other) => other !== monster) };
};

export function withMonsterKind(level: Level, monster: PlacedMonster, kind: MonsterKind, random: Random) {
  const swapped = { ...monster, kind, tokens: [] };
  const withSwapped = { ...level, monsters: level.monsters.map((other) => (other === monster ? swapped : other)) };
  return withGimmickUnder(withSwapped, kind, monster.position, random);
}

export function editableMonsters(level: Level, edits: Edits, focus = allPositions()) {
  return level.monsters.filter(({ position }) => isIn(focus, position) && !isFixed(edits, position));
}

const swapMonsterKind: Mutation = (level, edits, focus) => {
  const monster = pick(edits.random, editableMonsters(level, edits, focus));
  const kind = monster && pick(edits.random, MONSTER_KINDS.filter((other) => other !== monster.kind));
  return monster && kind && withMonsterKind(level, monster, kind, edits.random);
};

const moveUnit: Mutation = (level, edits, focus) => {
  const movable = [...level.heroes, ...level.monsters].filter(
    ({ position }) => isIn(focus, position) && !isFixed(edits, position),
  );
  const unit = pick(edits.random, movable);
  const destination =
    unit && pick(edits.random, freePositions(level).filter((position) => distanceBetween(position, unit.position) === 1));
  if (!unit || !destination) {
    return undefined;
  }
  const monster = placedMonsterAt(level, unit.position);
  if (monster) {
    return withMonsterMoved(level, monster, destination);
  }
  const isMoving = ({ position }: { position: Position }) => samePosition(position, unit.position);
  return { ...level, heroes: level.heroes.map((hero) => (isMoving(hero) ? { ...hero, position: destination } : hero)) };
};

const addWall: Mutation = (level, edits, focus) => {
  const position = pick(edits.random, freePositions(level, focus));
  return position && { ...setTileTokens(level, position, []), walls: [...level.walls, position] };
};

const removeWall: Mutation = (level, edits, focus) => {
  const wall = pick(
    edits.random,
    level.walls.filter((position) => isIn(focus, position) && !isFixed(edits, position)),
  );
  return wall && { ...level, walls: level.walls.filter((other) => other !== wall) };
};

const addToken: Mutation = (level, edits, focus) => {
  const position = pick(
    edits.random,
    focus.filter((tile) => !hasWall(level, tile)),
  );
  if (!position) {
    return undefined;
  }
  const type = aRelevantTokenType(edits);
  if (edits.random() >= UNIT_TOKEN_CHANCE) {
    return changeTileTokens(level, position, type, 1);
  }
  return placedMonsterAt(level, position)
    ? changeUnitTokens(level, position, type, 1)
    : withHeroTokens(level, edits, position, type, 1);
};

const removeToken: Mutation = (level, edits, focus) => {
  const stack = pick(
    edits.random,
    spareTokenStacks(level, edits.base).filter(({ position }) => isIn(focus, position)),
  );
  return stack && withOneTokenLess(level, stack);
};

const MUTATIONS: Mutation[] = [
  addMonster,
  removeMonster,
  swapMonsterKind,
  moveUnit,
  addWall,
  removeWall,
  addToken,
  removeToken,
];

export function mutated(level: Level, edits: Edits, focus = allPositions()) {
  return MUTATIONS[between(edits.random, 0, MUTATIONS.length - 1)](level, edits, focus);
}
