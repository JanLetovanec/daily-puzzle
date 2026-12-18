"use client";

import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";
import { puzzleFromLevel } from "@/game/level";
import { archivedPuzzle } from "@/game/puzzles/archivedPuzzles";
import { startingPuzzle } from "@/game/puzzles/scenarios";
import styles from "./DailyPuzzle.module.css";
import { PuzzleBoard } from "./PuzzleBoard";

function neverChanges() {
  return () => {};
}

function searchInUrl() {
  return window.location.search;
}

function noSearchWhilePrerendering() {
  return "";
}

export function DailyPuzzle({ children }: { children: ReactNode }) {
  const search = useSyncExternalStore(neverChanges, searchInUrl, noSearchWhilePrerendering);
  const parameters = new URLSearchParams(search);
  const archived = archivedPuzzle(parameters.get("puzzle"));
  if (archived) {
    return (
      <PuzzleBoard key={search} startingPuzzle={puzzleFromLevel(archived.level)}>
        <h1 className={styles.title}>
          <Link href="/archive/" className={styles.archiveLink}>
            Archive
          </Link>
          {archived.name ? ` · ${archived.name}` : ` #${archived.id}`}
        </h1>
      </PuzzleBoard>
    );
  }
  return (
    <PuzzleBoard key={search} startingPuzzle={startingPuzzle(parameters.get("scenario") ?? undefined)}>
      {children}
    </PuzzleBoard>
  );
}
