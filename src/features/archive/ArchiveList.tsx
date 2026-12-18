"use client";

import Link from "next/link";
import { puzzleFromLevel } from "@/game/level";
import { MONSTER_TEMPLATES } from "@/game/monsters";
import { shortTitle, type ArchivedPuzzle } from "@/game/puzzles/archive";
import { ARCHIVE } from "@/game/puzzles/archivedPuzzles";
import { parseSequence } from "@/game/solver/sequence";
import { Board } from "@/features/puzzle/Board";
import styles from "./ArchiveList.module.css";

function ignoreTileClick() {}

function summary({ level, solution }: ArchivedPuzzle) {
  const heroes = level.heroes.map(({ heroClass }) => heroClass).join(" & ");
  const monsters = level.monsters.map(({ kind }) => MONSTER_TEMPLATES[kind].name).join(", ");
  return `${parseSequence(solution).length} steps · ${heroes} vs ${monsters}`;
}

function ArchiveCard({ puzzle }: { puzzle: ArchivedPuzzle }) {
  const playLink = `/play/?puzzle=${puzzle.id}`;
  const title = puzzle.name ?? `Puzzle #${puzzle.id}`;
  return (
    <li className={styles.card}>
      <Link href={playLink} className={styles.preview} aria-label={`Play ${shortTitle(puzzle)}`}>
        <Board state={puzzleFromLevel(puzzle.level)} onTileClick={ignoreTileClick} />
      </Link>
      <div className={styles.details}>
        <h2 className={styles.cardTitle}>
          <Link href={playLink}>{title}</Link>
          {puzzle.label && <span className={styles.label}>{puzzle.label}</span>}
        </h2>
        <p>{summary(puzzle)}</p>
        <p className={styles.muted}>
          Added {puzzle.addedOn} · {puzzle.generator}
        </p>
        <details className={styles.solution}>
          <summary>Solution</summary>
          <p>{puzzle.solution}</p>
        </details>
      </div>
    </li>
  );
}

export function ArchiveList() {
  const newestFirst = [...ARCHIVE].reverse();
  return (
    <div className={styles.archive}>
      <header className={styles.header}>
        <h1 className={styles.title}>Puzzle Archive</h1>
        <Link href="/play/" className={styles.muted}>
          Daily puzzle
        </Link>
      </header>
      {newestFirst.length === 0 ? (
        <p className={styles.muted}>No archived puzzles yet.</p>
      ) : (
        <ol className={styles.list}>
          {newestFirst.map((puzzle) => (
            <ArchiveCard key={puzzle.id} puzzle={puzzle} />
          ))}
        </ol>
      )}
    </div>
  );
}
