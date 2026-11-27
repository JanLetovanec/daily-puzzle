import { getUnit, setTileTokens, tokensOnTile, updateUnit, type PuzzleState, type Unit } from "./puzzle";
import { addCount, countOf, type TokenType } from "./tokens";

export type Cost = { type: TokenType; count: number | "all" };

export type Payment = { state: PuzzleState; paid: number };

export function tokensYouHave(state: PuzzleState, unit: Unit, type: TokenType) {
  return countOf(unit.tokens, type) + countOf(tokensOnTile(state, unit.position), type);
}

export function canPay(state: PuzzleState, unit: Unit, { type, count }: Cost) {
  return tokensYouHave(state, unit, type) >= (count === "all" ? 1 : count);
}

export function payCost(state: PuzzleState, unitId: string, cost: Cost): Payment {
  const unit = getUnit(state, unitId);
  if (!canPay(state, unit, cost)) {
    throw new Error(`"${unitId}" cannot pay ${cost.count} ${cost.type}.`);
  }
  const { type } = cost;
  const tileTokens = tokensOnTile(state, unit.position);
  const paid = cost.count === "all" ? tokensYouHave(state, unit, type) : cost.count;
  const fromTile = Math.min(countOf(tileTokens, type), paid);
  const paidState = updateUnit(setTileTokens(state, unit.position, addCount(tileTokens, type, -fromTile)), unitId, () => ({
    tokens: addCount(unit.tokens, type, fromTile - paid),
  }));
  return { state: paidState, paid };
}
