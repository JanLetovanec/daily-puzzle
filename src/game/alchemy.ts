import type { Position } from "./board";
import { getUnit, setTileTokens, tokensOnTile, unitAt, updateUnit, type PuzzleState } from "./puzzle";
import { OPPOSING_PAIRS, addCount, countOf, opposites, type Token, type TokenType } from "./tokens";

type Mixed = { tileTokens: Token[]; unitTokens: Token[] };

type Cancelled = Mixed & { remaining: number };

function cancelAmount(first: Token[], firstType: TokenType, second: Token[], secondType: TokenType) {
  return Math.min(countOf(first, firstType), countOf(second, secondType));
}

function cancelIncoming(state: PuzzleState, position: Position, type: TokenType, count: number): Cancelled {
  let tileTokens = tokensOnTile(state, position);
  let unitTokens = unitAt(state, position)?.tokens ?? [];
  let remaining = count;
  for (const opposite of opposites(type)) {
    const fromTile = Math.min(countOf(tileTokens, opposite), remaining);
    tileTokens = addCount(tileTokens, opposite, -fromTile);
    remaining -= fromTile;
    const fromUnit = Math.min(countOf(unitTokens, opposite), remaining);
    unitTokens = addCount(unitTokens, opposite, -fromUnit);
    remaining -= fromUnit;
  }
  return { tileTokens, unitTokens, remaining };
}

export function gainTokens(state: PuzzleState, unitId: string, type: TokenType, count: number): PuzzleState {
  const { position } = getUnit(state, unitId);
  const { tileTokens, unitTokens, remaining } = cancelIncoming(state, position, type, count);
  return updateUnit(setTileTokens(state, position, tileTokens), unitId, () => ({
    tokens: addCount(unitTokens, type, remaining),
  }));
}

export function putTokens(state: PuzzleState, position: Position, type: TokenType, count: number): PuzzleState {
  const unit = unitAt(state, position);
  const { tileTokens, unitTokens, remaining } = cancelIncoming(state, position, type, count);
  const withTile = setTileTokens(state, position, addCount(tileTokens, type, remaining));
  return unit ? updateUnit(withTile, unit.id, () => ({ tokens: unitTokens })) : withTile;
}

export function mixedTokens(unit: Token[], tile: Token[]): Mixed {
  let tileTokens = tile;
  let unitTokens = unit;
  for (const [first, second] of OPPOSING_PAIRS) {
    const unitFirst = cancelAmount(unitTokens, first, tileTokens, second);
    unitTokens = addCount(unitTokens, first, -unitFirst);
    tileTokens = addCount(tileTokens, second, -unitFirst);
    const tileFirst = cancelAmount(tileTokens, first, unitTokens, second);
    tileTokens = addCount(tileTokens, first, -tileFirst);
    unitTokens = addCount(unitTokens, second, -tileFirst);
  }
  return { tileTokens, unitTokens };
}

export function settledTokens(tokens: Token[]): Token[] {
  return OPPOSING_PAIRS.reduce((settled, [first, second]) => {
    const cancelled = cancelAmount(settled, first, settled, second);
    return addCount(addCount(settled, first, -cancelled), second, -cancelled);
  }, tokens);
}

export function mixWithTile(state: PuzzleState, unitId: string): PuzzleState {
  const unit = getUnit(state, unitId);
  const { tileTokens, unitTokens } = mixedTokens(unit.tokens, tokensOnTile(state, unit.position));
  return updateUnit(setTileTokens(state, unit.position, tileTokens), unitId, () => ({ tokens: unitTokens }));
}
