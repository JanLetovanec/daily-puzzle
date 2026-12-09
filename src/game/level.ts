import { mixedTokens, settledTokens } from "./alchemy";
import { allPositions, isOnBoard, samePosition, type Position } from "./board";
import { HERO_TEMPLATES, type ActionId, type HeroClass } from "./heroes";
import { MAX_MONSTER_HP, MONSTER_TEMPLATES, type MonsterKind } from "./monsters";
import { setTileTokens, tokensOnTile, type PuzzleState, type TileTokens } from "./puzzle";
import { HERO_STATUS_IDS, endStatusesWithoutTokens, type StatusId } from "./statuses";
import { OPPOSING_PAIRS, TOKEN_INFO, addCount, countOf, type Token, type TokenType } from "./tokens";

export type PlacedHero = {
  heroClass: HeroClass;
  position: Position;
  tokens: Token[];
  statuses: StatusId[];
  actions: ActionId[];
};

export type PlacedMonster = { kind: MonsterKind; position: Position; hp: number; tokens: Token[] };

export type Level = {
  date: string;
  heroes: PlacedHero[];
  monsters: PlacedMonster[];
  tiles: TileTokens[];
  walls: Position[];
  fog: Position[];
};

export type Piece = { kind: "hero"; heroClass: HeroClass } | { kind: "monster"; monsterKind: MonsterKind } | { kind: "wall" } | { kind: "fog" };

const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

export function emptyLevel(date: string): Level {
  return { date, heroes: [], monsters: [], tiles: [], walls: [], fog: [] };
}

export function monsterId({ kind, position }: PlacedMonster) {
  return `${kind}-${position.column}-${position.row}`;
}

export function classActionIds(heroClass: HeroClass): ActionId[] {
  return HERO_TEMPLATES[heroClass].actions.map((action) => action.id);
}

export function puzzleFromLevel(level: Level): PuzzleState {
  return endStatusesWithoutTokens({
    heroes: level.heroes.map(({ heroClass, position, tokens, statuses, actions }) => ({
      ...HERO_TEMPLATES[heroClass],
      actions: HERO_TEMPLATES[heroClass].actions.filter((action) => actions.includes(action.id)),
      position,
      tokens,
      statuses,
      usedActionIds: [],
    })),
    monsters: level.monsters.map((monster) => ({
      id: monsterId(monster),
      kind: monster.kind,
      name: MONSTER_TEMPLATES[monster.kind].name,
      position: monster.position,
      hp: monster.hp,
      tokens: monster.tokens,
      statuses: [MONSTER_TEMPLATES[monster.kind].gimmick],
    })),
    tiles: level.tiles,
    walls: level.walls,
    tileStatuses: level.fog.map((position) => ({ position, status: "fog" })),
  });
}

function isAt(position: Position) {
  return (placed: { position: Position }) => samePosition(placed.position, position);
}

function isElsewhere(position: Position) {
  return (placed: { position: Position }) => !samePosition(placed.position, position);
}

export function heroAt(level: Level, position: Position) {
  return level.heroes.find(isAt(position));
}

export function placedMonsterAt(level: Level, position: Position) {
  return level.monsters.find(isAt(position));
}

export function hasWall(level: Level, position: Position) {
  return level.walls.some((wall) => samePosition(wall, position));
}

export function hasFog(level: Level, position: Position) {
  return level.fog.some((fogged) => samePosition(fogged, position));
}

function withoutUnitAt(level: Level, position: Position): Level {
  return {
    ...level,
    heroes: level.heroes.filter(isElsewhere(position)),
    monsters: level.monsters.filter(isElsewhere(position)),
  };
}

function withoutWallAt(level: Level, position: Position): Level {
  return { ...level, walls: level.walls.filter((wall) => !samePosition(wall, position)) };
}

function withoutFogAt(level: Level, position: Position): Level {
  return { ...level, fog: level.fog.filter((fogged) => !samePosition(fogged, position)) };
}

function placeHero(level: Level, heroClass: HeroClass, position: Position): Level {
  const moving = level.heroes.find((hero) => hero.heroClass === heroClass);
  const cleared = withoutWallAt(withoutUnitAt(level, position), position);
  const hero = {
    heroClass,
    position,
    tokens: moving?.tokens ?? [],
    statuses: moving?.statuses ?? [],
    actions: moving?.actions ?? classActionIds(heroClass),
  };
  return { ...cleared, heroes: [...cleared.heroes.filter((other) => other.heroClass !== heroClass), hero] };
}

function placeMonster(level: Level, kind: MonsterKind, position: Position): Level {
  const cleared = withoutWallAt(withoutUnitAt(level, position), position);
  const monster = { kind, position, hp: MONSTER_TEMPLATES[kind].hp, tokens: [] };
  return { ...cleared, monsters: [...cleared.monsters, monster] };
}

function placeWall(level: Level, position: Position): Level {
  const emptied = withoutFogAt(withoutWallAt(withoutUnitAt(level, position), position), position);
  const cleared = setTileTokens(emptied, position, []);
  return { ...cleared, walls: [...cleared.walls, position] };
}

function placeFog(level: Level, position: Position): Level {
  const cleared = withoutFogAt(withoutWallAt(level, position), position);
  const isDark = countOf(tokensOnTile(cleared, position), "darkness") > 0;
  const darkened = isDark ? cleared : changeTileTokens(cleared, position, "darkness", 1);
  return { ...darkened, fog: [...darkened.fog, position] };
}

export function placePiece(level: Level, piece: Piece, position: Position): Level {
  switch (piece.kind) {
    case "hero":
      return placeHero(level, piece.heroClass, position);
    case "monster":
      return placeMonster(level, piece.monsterKind, position);
    case "wall":
      return placeWall(level, position);
    case "fog":
      return placeFog(level, position);
  }
}

export function eraseTopmost(level: Level, position: Position): Level {
  if (heroAt(level, position) || placedMonsterAt(level, position)) {
    return withoutUnitAt(level, position);
  }
  if (hasWall(level, position)) {
    return withoutWallAt(level, position);
  }
  if (hasFog(level, position)) {
    return withoutFogAt(level, position);
  }
  return setTileTokens(level, position, []);
}

export function changeTileTokens(level: Level, position: Position, type: TokenType, amount: number): Level {
  if (hasWall(level, position)) {
    return level;
  }
  return setTileTokens(level, position, addCount(tokensOnTile(level, position), type, amount));
}

export function changeUnitTokens(level: Level, position: Position, type: TokenType, amount: number): Level {
  const change = <Placed extends { position: Position; tokens: Token[] }>(placed: Placed) =>
    samePosition(placed.position, position) ? { ...placed, tokens: addCount(placed.tokens, type, amount) } : placed;
  return { ...level, heroes: level.heroes.map(change), monsters: level.monsters.map(change) };
}

function changeHeroAt(level: Level, position: Position, change: (hero: PlacedHero) => PlacedHero): Level {
  return { ...level, heroes: level.heroes.map((hero) => (samePosition(hero.position, position) ? change(hero) : hero)) };
}

function toggled<Item>(items: Item[], item: Item) {
  return items.includes(item) ? items.filter((kept) => kept !== item) : [...items, item];
}

export function toggleHeroStatus(level: Level, position: Position, status: StatusId): Level {
  return changeHeroAt(level, position, (hero) => ({ ...hero, statuses: toggled(hero.statuses, status) }));
}

export function toggleHeroAction(level: Level, position: Position, actionId: ActionId): Level {
  return changeHeroAt(level, position, (hero) => {
    const actions = toggled(hero.actions, actionId);
    return { ...hero, actions: classActionIds(hero.heroClass).filter((id) => actions.includes(id)) };
  });
}

export function changeMonsterHp(level: Level, position: Position, amount: number): Level {
  const change = (monster: PlacedMonster) =>
    samePosition(monster.position, position)
      ? { ...monster, hp: Math.min(MAX_MONSTER_HP, Math.max(1, monster.hp + amount)) }
      : monster;
  return { ...level, monsters: level.monsters.map(change) };
}

function unitTokensAt(level: Level, position: Position) {
  return (heroAt(level, position) ?? placedMonsterAt(level, position))?.tokens ?? [];
}

function clashesAt(level: Level, position: Position) {
  const together = [...tokensOnTile(level, position), ...unitTokensAt(level, position)];
  const isThere = (type: TokenType) => together.some((token) => token.type === type);
  return OPPOSING_PAIRS.filter(([first, second]) => isThere(first) && isThere(second));
}

function settledAt(level: Level, position: Position): Level {
  const settled = mixedTokens(settledTokens(unitTokensAt(level, position)), settledTokens(tokensOnTile(level, position)));
  const withSettledTokens = <Placed extends PlacedHero | PlacedMonster>(placed: Placed) =>
    samePosition(placed.position, position) ? { ...placed, tokens: settled.unitTokens } : placed;
  const units = { ...level, heroes: level.heroes.map(withSettledTokens), monsters: level.monsters.map(withSettledTokens) };
  return setTileTokens(units, position, settled.tileTokens);
}

export function settledLevel(level: Level): Level {
  return [...level.tiles, ...level.heroes, ...level.monsters].reduce(
    (settled, { position }) => (clashesAt(settled, position).length > 0 ? settledAt(settled, position) : settled),
    level,
  );
}

function alchemyProblems(level: Level): string[] {
  return allPositions().flatMap((position) =>
    clashesAt(level, position).map(
      ([first, second]) =>
        `${TOKEN_INFO[first].name} and ${TOKEN_INFO[second].name} at ${position.column},${position.row} ` +
        "would cancel out at the start.",
    ),
  );
}

function fogProblems(level: Level): string[] {
  return level.fog
    .filter((position) => countOf(tokensOnTile(level, position), "darkness") === 0)
    .map(({ column, row }) => `Fog at ${column},${row} has no Darkness, so it lifts at the start.`);
}

export function levelProblems(level: Level): string[] {
  return [
    ...(DATE_FORMAT.test(level.date) ? [] : ["Pick a date."]),
    ...(level.heroes.length === 0 ? ["Place at least one hero."] : []),
    ...(level.monsters.length === 0 ? ["Place at least one monster."] : []),
    ...alchemyProblems(level),
    ...fogProblems(level),
  ];
}

function ensure(condition: boolean, problem: string): asserts condition {
  if (!condition) {
    throw new Error(`Not a level: ${problem}`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function listAt(record: Record<string, unknown>, key: string): unknown[] {
  const value = record[key];
  ensure(Array.isArray(value), `"${key}" must be a list.`);
  return value;
}

function oneOf<Value extends string>(value: unknown, allowed: readonly Value[], what: string): Value {
  ensure(typeof value === "string" && (allowed as readonly string[]).includes(value), `unknown ${what} "${value}".`);
  return value as Value;
}

function parsePosition(value: unknown): Position {
  ensure(isRecord(value), "a position must be { column, row }.");
  const { column, row } = value;
  ensure(typeof column === "number" && typeof row === "number", "a position must be { column, row }.");
  const position = { column, row };
  ensure(isOnBoard(position), `${column},${row} is off the board.`);
  return position;
}

function parseTokens(value: unknown): Token[] {
  ensure(Array.isArray(value), '"tokens" must be a list.');
  return value.map((token) => {
    ensure(isRecord(token), "a token must be { type, count }.");
    const count = token.count;
    ensure(
      typeof count === "number" && Number.isInteger(count) && count > 0,
      "a token count must be a whole number above 0.",
    );
    return { type: oneOf(token.type, Object.keys(TOKEN_INFO) as TokenType[], "token"), count };
  });
}

function parseHero(value: unknown): PlacedHero {
  ensure(isRecord(value), "a hero must be an object.");
  const statuses = listAt(value, "statuses").map((status) => oneOf(status, HERO_STATUS_IDS, "status"));
  const heroClass = oneOf(value.heroClass, Object.keys(HERO_TEMPLATES) as HeroClass[], "hero class");
  const allActions = classActionIds(heroClass);
  const actions =
    value.actions === undefined
      ? allActions
      : listAt(value, "actions").map((action) => oneOf(action, allActions, `${heroClass} action`));
  return { heroClass, position: parsePosition(value.position), tokens: parseTokens(value.tokens), statuses, actions };
}

function parseMonster(value: unknown): PlacedMonster {
  ensure(isRecord(value), "a monster must be an object.");
  const kind = oneOf(value.kind, Object.keys(MONSTER_TEMPLATES) as MonsterKind[], "monster");
  const hp = value.hp ?? MONSTER_TEMPLATES[kind].hp;
  ensure(
    typeof hp === "number" && Number.isInteger(hp) && hp >= 1 && hp <= MAX_MONSTER_HP,
    `a monster's HP must be a whole number from 1 to ${MAX_MONSTER_HP}.`,
  );
  return { kind, position: parsePosition(value.position), hp, tokens: parseTokens(value.tokens) };
}

function parseTile(value: unknown): TileTokens {
  ensure(isRecord(value), "a tile must be { position, tokens }.");
  return { position: parsePosition(value.position), tokens: parseTokens(value.tokens) };
}

export function parseLevel(json: string): Level {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error("Not a level: this is not valid JSON.");
  }
  return levelFromValue(value);
}

export function levelFromValue(value: unknown): Level {
  ensure(isRecord(value), "expected a JSON object.");
  const date = value.date;
  ensure(typeof date === "string" && DATE_FORMAT.test(date), '"date" must look like 2026-11-26.');
  const level = {
    date,
    heroes: listAt(value, "heroes").map(parseHero),
    monsters: listAt(value, "monsters").map(parseMonster),
    tiles: listAt(value, "tiles").map(parseTile),
    walls: listAt(value, "walls").map(parsePosition),
    fog: value.fog === undefined ? [] : listAt(value, "fog").map(parsePosition),
  };
  const heroClasses = level.heroes.map((hero) => hero.heroClass);
  ensure(new Set(heroClasses).size === heroClasses.length, "each hero class may appear only once.");
  const occupied = [...level.heroes, ...level.monsters].map(({ position }) => position).concat(level.walls);
  ensure(
    occupied.every((position, index) => occupied.findIndex((other) => samePosition(other, position)) === index),
    "two units or walls share a tile.",
  );
  return level;
}

export function levelJson(level: Level) {
  return JSON.stringify(level, null, 2);
}
