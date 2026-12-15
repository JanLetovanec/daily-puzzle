"use client";

import { useEffect, useRef, useState } from "react";
import boardStyles from "@/features/puzzle/Board.module.css";
import {
  EMPTY_REVIEW,
  reviewText,
  type DraftGroup,
  type DraftSheet,
  type IconKind,
  type Review,
} from "./draftSheet";
import styles from "./IconDrafts.module.css";

// Relative, so the page also finds its sheet under the deployed site's base path.
const SHEET_URL = "sheet.json";

type Loaded = { sheet: DraftSheet } | { error: string };

async function loadSheet(): Promise<Loaded> {
  const response = await fetch(SHEET_URL, { cache: "no-store" });
  const body = await response.json();
  return response.ok ? { sheet: body } : { error: body.error ?? `Could not load drafts (${response.status}).` };
}

function Icon({ svg, kind, size }: { svg: string; kind: IconKind; size: "real" | "large" }) {
  const markup = kind === "unit" ? svg.replace("<svg ", `<svg class="${boardStyles.hero}" `) : svg;
  return <span className={`${styles.icon} ${styles[kind]} ${styles[size]}`} dangerouslySetInnerHTML={{ __html: markup }} />;
}

function toggled(keys: string[], key: string) {
  return keys.includes(key) ? keys.filter((kept) => kept !== key) : [...keys, key];
}

function GroupReview({
  group,
  review,
  onChange,
}: {
  group: DraftGroup;
  review: Review;
  onChange: (review: Review) => void;
}) {
  return (
    <section className={styles.group}>
      <h2 className={styles.groupTitle}>{group.name}</h2>
      {group.compare.length > 0 && (
        <div className={styles.compare}>
          {group.compare.map(({ name, svg }) => (
            <figure key={name} className={styles.existing}>
              <Icon svg={svg} kind={group.kind} size="real" />
              <figcaption>{name}</figcaption>
            </figure>
          ))}
        </div>
      )}
      <div className={styles.variants}>
        {group.variants.map(({ key, svg, note, recommended }) => (
          <div key={key} className={review.picked.includes(key) ? styles.variantPicked : styles.variant}>
            <label className={styles.pick}>
              <span className={styles.pickRow}>
                <input
                  type="checkbox"
                  checked={review.picked.includes(key)}
                  onChange={() => onChange({ ...review, picked: toggled(review.picked, key) })}
                />
                {key}
                {recommended && <span title="Recommended">★</span>}
              </span>
              <span className={styles.previews}>
                <Icon svg={svg} kind={group.kind} size="real" />
                <Icon svg={svg} kind={group.kind} size="large" />
              </span>
            </label>
            {note && <p className={styles.note}>{note}</p>}
            <input
              className={styles.comment}
              placeholder={`Comment on ${key}`}
              value={review.notes[key] ?? ""}
              onChange={(event) => onChange({ ...review, notes: { ...review.notes, [key]: event.target.value } })}
            />
          </div>
        ))}
      </div>
      {group.variants.length > 0 && (
        <input
          className={styles.comment}
          placeholder={`Comment on ${group.name}`}
          value={review.overall}
          onChange={(event) => onChange({ ...review, overall: event.target.value })}
        />
      )}
    </section>
  );
}

export function IconDrafts() {
  const [loaded, setLoaded] = useState<Loaded>();
  const [reviews, setReviews] = useState<Record<string, Review>>({});
  const [copyStatus, setCopyStatus] = useState<string>();
  const summaryRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    loadSheet().then(setLoaded);
  }, []);

  async function reload() {
    setReviews({});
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
        <button onClick={reload}>Reload</button>
      </main>
    );
  }

  const { sheet } = loaded;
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
        <button onClick={reload}>Reload</button>
      </header>
      {sheet.groups.map((group) => (
        <GroupReview
          key={group.name}
          group={group}
          review={reviews[group.name] ?? EMPTY_REVIEW}
          onChange={(review) => setReviews({ ...reviews, [group.name]: review })}
        />
      ))}
      <footer className={styles.footer}>
        <textarea ref={summaryRef} className={styles.summary} readOnly value={summary} rows={4} />
        <div className={styles.copyRow}>
          <button className={styles.copy} onClick={copy}>
            Copy review
          </button>
          {copyStatus && <span>{copyStatus}</span>}
        </div>
      </footer>
    </main>
  );
}
