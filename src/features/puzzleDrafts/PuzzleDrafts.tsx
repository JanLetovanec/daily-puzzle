"use client";

import { useEffect, useRef, useState } from "react";
import { puzzleFromLevel } from "@/game/level";
import { describeStep, parseSequence } from "@/game/solver/sequence";
import { Board } from "@/features/puzzle/Board";
import { PuzzleBoard } from "@/features/puzzle/PuzzleBoard";
import {
  EMPTY_REVIEW,
  lineup,
  reviewText,
  stepCount,
  type DraftSheet,
  type PuzzleDraft,
  type Review,
  type Verdict,
} from "./draftSheet";
import styles from "./PuzzleDrafts.module.css";

// Relative, so the page also finds its sheet under the deployed site's base path.
const SHEET_URL = "sheet.json";
const VERDICTS: Verdict[] = ["good", "bad"];

type Loaded = { sheet: DraftSheet } | { error: string };

async function loadSheet(): Promise<Loaded> {
  const response = await fetch(SHEET_URL, { cache: "no-store" });
  const body = await response.json();
  return response.ok ? { sheet: body } : { error: body.error ?? `Could not load drafts (${response.status}).` };
}

function ignoreTileClick() {}

function DraftCard({
  draft,
  review,
  onChange,
  onPlay,
}: {
  draft: PuzzleDraft;
  review: Review;
  onChange: (review: Review) => void;
  onPlay: () => void;
}) {
  return (
    <li className={styles.card}>
      <button type="button" className={styles.preview} onClick={onPlay} aria-label={`Play draft #${draft.key}`}>
        <Board state={puzzleFromLevel(draft.level)} onTileClick={ignoreTileClick} />
      </button>
      <div className={styles.details}>
        <h2 className={styles.cardTitle}>
          #{draft.key} · {stepCount(draft)} steps
        </h2>
        <p>{lineup(draft)}</p>
        <p className={styles.muted}>{draft.approach}</p>
        {draft.interest && <p className={styles.muted}>{draft.interest}</p>}
        <details className={styles.spoilers}>
          <summary>Spoilers</summary>
          {draft.spoilers.length > 0 && (
            <ul>
              {draft.spoilers.map((spoiler) => (
                <li key={spoiler}>{spoiler}</li>
              ))}
            </ul>
          )}
          <h3 className={styles.solutionTitle}>Solution</h3>
          <ol>
            {parseSequence(draft.solution).map((step, index) => (
              <li key={index}>{describeStep(step)}</li>
            ))}
          </ol>
        </details>
        <div className={styles.verdicts}>
          {VERDICTS.map((verdict) => (
            <button
              key={verdict}
              type="button"
              className={review.verdict === verdict ? styles.verdictPicked : styles.verdict}
              onClick={() => onChange({ ...review, verdict: review.verdict === verdict ? undefined : verdict })}
            >
              {verdict}
            </button>
          ))}
          <button type="button" className={styles.verdict} onClick={onPlay}>
            Play
          </button>
        </div>
        <input
          className={styles.comment}
          placeholder={`Comment on #${draft.key}`}
          value={review.comment}
          onChange={(event) => onChange({ ...review, comment: event.target.value })}
        />
      </div>
    </li>
  );
}

export function PuzzleDrafts() {
  const [loaded, setLoaded] = useState<Loaded>();
  const [reviews, setReviews] = useState<Record<string, Review>>({});
  const [playedKey, setPlayedKey] = useState<string>();
  const [copyStatus, setCopyStatus] = useState<string>();
  const summaryRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    loadSheet().then(setLoaded);
  }, []);

  async function reload() {
    setReviews({});
    setPlayedKey(undefined);
    setCopyStatus(undefined);
    setLoaded(await loadSheet());
  }

  if (!loaded) {
    return <main className={styles.main}>Loading drafts...</main>;
  }
  if ("error" in loaded) {
    return (
      <main className={styles.main}>
        <p>No drafts to show: {loaded.error}</p>
        <button type="button" className={styles.control} onClick={reload}>
          Reload
        </button>
      </main>
    );
  }

  const { sheet } = loaded;
  const played = sheet.drafts.find(({ key }) => key === playedKey);
  if (played) {
    return (
      <main className={styles.playing}>
        <PuzzleBoard key={played.key} startingPuzzle={puzzleFromLevel(played.level)}>
          <h1 className={styles.title}>
            <button type="button" className={styles.backLink} onClick={() => setPlayedKey(undefined)}>
              Drafts
            </button>{" "}
            #{played.key}
          </h1>
        </PuzzleBoard>
      </main>
    );
  }

  const summary = reviewText(sheet, reviews);

  async function copy() {
    try {
      await navigator.clipboard.writeText(summary);
      setCopyStatus("Copied - paste it to Claude.");
    } catch {
      summaryRef.current?.select();
      setCopyStatus("Clipboard blocked - the text is selected, copy it by hand.");
    }
  }

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1 className={styles.title}>{sheet.title}</h1>
        <button type="button" className={styles.control} onClick={reload}>
          Reload
        </button>
      </header>
      {sheet.drafts.length === 0 && (
        <p className={styles.muted}>No drafts yet: add --draft to an npm run puzzle command.</p>
      )}
      <ol className={styles.list}>
        {sheet.drafts.map((draft) => (
          <DraftCard
            key={draft.key}
            draft={draft}
            review={reviews[draft.key] ?? EMPTY_REVIEW}
            onChange={(review) => setReviews({ ...reviews, [draft.key]: review })}
            onPlay={() => setPlayedKey(draft.key)}
          />
        ))}
      </ol>
      {sheet.drafts.length > 0 && (
        <footer className={styles.footer}>
          <textarea ref={summaryRef} className={styles.summary} readOnly value={summary} rows={4} />
          <div className={styles.copyRow}>
            <button type="button" className={styles.control} onClick={copy}>
              Copy review
            </button>
            {copyStatus && <span>{copyStatus}</span>}
          </div>
        </footer>
      )}
    </main>
  );
}
