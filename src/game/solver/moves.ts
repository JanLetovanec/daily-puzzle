import {
  actionChoices,
  actionTargets,
  choiceKey,
  isActionAvailable,
  isTileChoice,
  isTokenChoice,
  performAction,
  tryPerformAction,
  type ActionChoice,
} from "../actions";
import type { Position } from "../board";
import { HERO_TEMPLATES, type ActionId, type Hero } from "../heroes";
import type { PuzzleState } from "../puzzle";
import { hasStatus } from "../statuses";
import { TOKEN_INFO, type Token } from "../tokens";

export type Move = { heroId: string; actionId: ActionId; target: Position; choice?: ActionChoice };

export function movesOnto(state: PuzzleState, hero: Hero, actionId: ActionId, target: Position): Move[] {
  const move = { heroId: hero.id, actionId, target };
  const choices = actionChoices(state, hero.id, actionId, target);
  return choices ? choices.map((choice) => ({ ...move, choice })) : [move];
}

export function legalMoves(state: PuzzleState): Move[] {
  return state.heroes.flatMap((hero) =>
    hero.actions
      .filter(({ id }) => isActionAvailable(state, hero, id))
      .flatMap(({ id }) => actionTargets(state, hero, id).flatMap((target) => movesOnto(state, hero, id, target))),
  );
}

export function applyMove(state: PuzzleState, { heroId, actionId, target, choice }: Move) {
  return performAction(state, heroId, actionId, target, choice);
}

export function tryMove(state: PuzzleState, { heroId, actionId, target, choice }: Move) {
  return tryPerformAction(state, heroId, actionId, target, choice);
}

export function isWon(state: PuzzleState) {
  return !state.failure && state.monsters.every((monster) => hasStatus(monster, "frozen"));
}

export function sameMove(first: Move, second: Move) {
  return moveKey(first) === moveKey(second);
}

export function moveKey({ heroId, actionId, target, choice }: Move) {
  return `${heroId}:${actionId}@${target.column},${target.row}${choice ? `:${choiceKey(choice)}` : ""}`;
}

export function actionName(hero: Pick<Hero, "heroClass">, actionId: ActionId) {
  return HERO_TEMPLATES[hero.heroClass].actions.find(({ id }) => id === actionId)?.name ?? actionId;
}

function anyHeroActionName(actionId: ActionId) {
  const templates = Object.values(HERO_TEMPLATES);
  return templates.flatMap(({ actions }) => actions).find(({ id }) => id === actionId)?.name ?? actionId;
}

function choiceNote(choice: ActionChoice | undefined) {
  if (!choice) {
    return "";
  }
  if (isTileChoice(choice)) {
    return ` (then ${choice.column},${choice.row})`;
  }
  return isTokenChoice(choice) ? ` (${TOKEN_INFO[choice].name})` : ` (refresh ${anyHeroActionName(choice)})`;
}

export function describeMove(state: PuzzleState, move: Move) {
  const hero = state.heroes.find(({ id }) => id === move.heroId);
  if (!hero) {
    return moveKey(move);
  }
  return `${hero.name} ${actionName(hero, move.actionId)} ${move.target.column},${move.target.row}${choiceNote(move.choice)}`;
}

export function describeLine(state: PuzzleState, line: Move[]) {
  return line.map((move) => describeMove(state, move)).join(" → ");
}

const positionKey = ({ column, row }: Position) => `${column}${row}`;
const tokensKey = (tokens: Token[]) => tokens.map(({ type, count }) => `${type}${count}`).sort().join();
const sortedKey = (items: string[]) => [...items].sort().join();

export function stateKey(state: PuzzleState) {
  return [
    ...state.heroes.map(
      (hero) =>
        `${positionKey(hero.position)}${tokensKey(hero.tokens)}/${sortedKey(hero.statuses)}/${sortedKey(hero.usedActionIds)}`,
    ),
    ...state.monsters.map(
      (monster) =>
        `${monster.id}${positionKey(monster.position)}h${monster.hp}${tokensKey(monster.tokens)}/${sortedKey(monster.statuses)}`,
    ),
    sortedKey(state.tiles.map((tile) => positionKey(tile.position) + tokensKey(tile.tokens))),
    sortedKey(state.tileStatuses.map((tile) => positionKey(tile.position) + tile.status)),
  ].join("|");
}
