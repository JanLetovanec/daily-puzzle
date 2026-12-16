"use client";

import Link from "next/link";
import { useRef } from "react";
import { SCENARIO_NAMES } from "@/game/puzzles/scenarios";
import styles from "./ScenarioPicker.module.css";

export function ScenarioPicker({ buttonClassName }: { buttonClassName: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={buttonClassName} onClick={() => dialog.current?.showModal()}>
        Scenarios
      </button>
      <dialog ref={dialog} className={styles.dialog} closedby="any">
        <header className={styles.header}>
          <h2 className={styles.title}>Scenarios</h2>
          <button type="button" className={styles.close} onClick={() => dialog.current?.close()}>
            Close
          </button>
        </header>
        <ul className={styles.list}>
          {SCENARIO_NAMES.map((name) => (
            <li key={name}>
              <Link href={`/play/?scenario=${name}`} className={styles.scenario}>
                {name}
              </Link>
            </li>
          ))}
        </ul>
      </dialog>
    </>
  );
}
