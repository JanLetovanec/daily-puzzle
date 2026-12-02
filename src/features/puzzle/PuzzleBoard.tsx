"use client";

import { useState, type ReactNode } from "react";
import {
  actionAvailability,
  actionChoices,
  actionTargets,
  performActionSteps,
  slaysAlly,
  type Availability,
} from "@/game/actions";
import { samePosition, type Position } from "@/game/board";
import type { ActionId, HeroAction } from "@/game/heroes";
import { harmedBy } from "@/game/combat";
import { getHero, getUnit, isHero, isWall, tokensOnTile, unitAt, type Failure, type PuzzleState } from "@/game/puzzle";
import { isWon } from "@/game/solver/moves";
import { endStatusesWithoutTokens, tileStatusesAt } from "@/game/statuses";
import { Board } from "./Board";
import styles from "./PuzzleBoard.module.css";
import { TilePanel, type Choice, type Detail } from "./TilePanel";
import { useStepPlayback } from "./useStepPlayback";

function failureText(state: PuzzleState, failure: Failure) {
  return `The ${getHero(state, failure.heroId).name} was slain by the ${harmedBy(state, failure)}. Undo to try again.`;
}

type Selection = { tile: Position; actionId?: ActionId; detail?: Detail; pendingTarget?: Position };

export function PuzzleBoard({ startingPuzzle, children }: { startingPuzzle: PuzzleState; children: ReactNode }) {
  const [history, setHistory] = useState<PuzzleState[]>(() => [endStatusesWithoutTokens(startingPuzzle)]);
  const [selection, setSelection] = useState<Selection>();

  const playback = useStepPlayback();

  const state = history[history.length - 1];
  const shown = playback.step?.state ?? state;
  const cause = playback.step?.cause;
  const isSolved = !playback.isPlaying && isWon(state);
  const selectedUnit = selection && unitAt(state, selection.tile);
  const selectedHero = selectedUnit && isHero(selectedUnit) ? selectedUnit : undefined;
  const selectedAction = selectedHero?.actions.find((action) => action.id === selection?.actionId);
  const availability = (action: HeroAction): Availability =>
    selectedHero ? actionAvailability(state, selectedHero, action.id) : "noTarget";
  const targets =
    !playback.isPlaying && selectedHero && selectedAction && availability(selectedAction) === "ready"
      ? actionTargets(state, selectedHero, selectedAction.id)
      : [];

  const fatalTargets =
    selectedHero && selectedAction
      ? targets.filter((target) => slaysAlly(state, selectedHero.id, selectedAction.id, target))
      : [];

  const pendingTarget = selection?.pendingTarget;
  const pendingChoices = selectedAction && pendingTarget && actionChoices(state, selectedAction.id, pendingTarget);
  const pendingHero = pendingTarget && unitAt(state, pendingTarget);

  const commit = (next: PuzzleState) => setHistory([...history, next]);

  const perform = (heroId: string, actionId: ActionId, target: Position, choice?: ActionId) => {
    const steps = performActionSteps(state, heroId, actionId, target, choice);
    const next = steps[steps.length - 1].state;
    commit(next);
    playback.play(steps);
    setSelection({ tile: getUnit(next, heroId).position });
  };

  const choice: Choice | undefined =
    selectedHero && selectedAction && pendingTarget && pendingChoices && pendingHero && isHero(pendingHero)
      ? {
          prompt: `${selectedAction.name}: pick one of ${pendingHero.name}'s used actions.`,
          options: pendingHero.actions.filter((action) => pendingChoices.includes(action.id)),
          onPick: (option) => perform(selectedHero.id, selectedAction.id, pendingTarget, option.id),
        }
      : undefined;

  const handleTileClick = (position: Position) => {
    if (playback.isPlaying) {
      playback.skip();
      return;
    }
    if (isWall(state, position)) {
      setSelection(undefined);
      return;
    }
    if (selection && selectedHero && selectedAction && targets.some((target) => samePosition(target, position))) {
      if (actionChoices(state, selectedAction.id, position)) {
        setSelection({ ...selection, detail: undefined, pendingTarget: position });
        return;
      }
      perform(selectedHero.id, selectedAction.id, position);
      return;
    }
    if (selection && samePosition(selection.tile, position)) {
      const hasFocus = selection.actionId !== undefined || selection.detail !== undefined;
      setSelection(hasFocus ? { tile: position } : undefined);
      return;
    }
    setSelection({ tile: position });
  };

  const handleActionClick = (action: HeroAction) => {
    if (selection) {
      setSelection({ tile: selection.tile, actionId: selection.actionId === action.id ? undefined : action.id });
    }
  };

  const handleDetailClick = (detail: Detail) => {
    if (selection) {
      setSelection({ ...selection, detail });
    }
  };

  const closeDetails = () => {
    if (selection) {
      setSelection(selection.detail ? { ...selection, detail: undefined } : { tile: selection.tile });
    }
  };

  const undo = () => {
    playback.skip();
    setHistory(history.slice(0, -1));
    setSelection(selection && { tile: selection.tile });
  };

  const reset = () => {
    playback.skip();
    setHistory([history[0]]);
    setSelection(undefined);
  };

  return (
    <div className={styles.puzzle}>
      <header className={styles.toolbar}>
        {children}
        <div className={styles.controls}>
          <button type="button" className={styles.control} onClick={undo} disabled={history.length === 1}>
            Undo
          </button>
          <button type="button" className={styles.control} onClick={reset} disabled={history.length === 1}>
            Reset
          </button>
        </div>
      </header>

      <div className={styles.boardArea}>
        <Board
          state={shown}
          selectedTile={selection?.tile}
          selectedUnitId={selectedHero?.id}
          targets={pendingTarget ? [pendingTarget] : targets}
          fatalTargets={fatalTargets}
          cause={cause}
          onTileClick={handleTileClick}
        />
        {isSolved && (
          <p className={styles.solved} role="status">
            Solved
          </p>
        )}
      </div>

      {shown.failure && (
        <p className={styles.failure} role="alert">
          {failureText(shown, shown.failure)}
        </p>
      )}

      {selection ? (
        <TilePanel
          unit={selectedUnit}
          availability={availability}
          tileTokens={tokensOnTile(state, selection.tile)}
          tileStatuses={tileStatusesAt(state, selection.tile)}
          choice={choice}
          selectedAction={selectedAction}
          detail={selection.detail}
          onActionClick={handleActionClick}
          onDetailClick={handleDetailClick}
          onCloseDetails={closeDetails}
        />
      ) : (
        <p className={styles.hint}>Tap a tile to see what&apos;s on it.</p>
      )}
    </div>
  );
}
