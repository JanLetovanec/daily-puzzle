"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { startingPuzzle } from "@/game/puzzles/scenarios";
import { PuzzleBoard } from "./PuzzleBoard";

function neverChanges() {
  return () => {};
}

function scenarioInUrl() {
  return new URLSearchParams(window.location.search).get("scenario") ?? undefined;
}

function noScenarioWhilePrerendering() {
  return undefined;
}

export function DailyPuzzle({ children }: { children: ReactNode }) {
  const scenario = useSyncExternalStore(neverChanges, scenarioInUrl, noScenarioWhilePrerendering);
  return (
    <PuzzleBoard key={scenario} startingPuzzle={startingPuzzle(scenario)}>
      {children}
    </PuzzleBoard>
  );
}
