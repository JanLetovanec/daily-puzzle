"use client";

import { useState } from "react";
import { HERO_TEMPLATES, type HeroClass } from "@/game/heroes";
import { puzzleFromLevel, type Level } from "@/game/level";
import { actionName } from "@/game/solver/moves";
import { describeSequence, type SequenceStep } from "@/game/solver/sequence";
import { Board } from "@/features/puzzle/Board";
import { ACTION_ICONS } from "@/features/puzzle/icons";
import styles from "./LevelEditor.module.css";
import { archivePuzzle, checkSolution, type SolverReport } from "./solverRequests";

export type SolverState = { steps: SequenceStep[]; report?: SolverReport };

export type NoticeTone = "info" | "error";

type SolutionWorkspaceProps = {
  level: Level;
  solver: SolverState;
  onSolverChange: (solver: SolverState) => void;
  onArchived: () => void;
  onNotice: (tone: NoticeTone, text: string) => void;
};

const HERO_CLASSES = Object.keys(HERO_TEMPLATES) as HeroClass[];

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function ActionPicker({ onAdd }: { onAdd: (step: SequenceStep) => void }) {
  return (
    <nav className={styles.palette} aria-label="Actions">
      {HERO_CLASSES.map((heroClass) => (
        <section key={heroClass} className={styles.paletteGroup}>
          <h2 className={styles.sectionTitle}>{heroClass}</h2>
          {HERO_TEMPLATES[heroClass].actions.map(({ id, name }) => {
            const Icon = ACTION_ICONS[id];
            return (
              <button
                key={id}
                type="button"
                className={styles.paletteItem}
                onClick={() => onAdd({ heroClass, actionId: id })}
              >
                <span className={styles.paletteIcon}>{Icon && <Icon className={styles.actionIcon} aria-hidden />}</span>
                <span className={styles.paletteText}>{name}</span>
              </button>
            );
          })}
        </section>
      ))}
    </nav>
  );
}

type StepRowProps = {
  step: SequenceStep;
  index: number;
  count: number;
  onMove: (offset: number) => void;
  onRemove: () => void;
};

function StepRow({ step, index, count, onMove, onRemove }: StepRowProps) {
  const Icon = ACTION_ICONS[step.actionId];
  return (
    <li className={styles.stepRow}>
      <span className={styles.stepNumber}>{index + 1}.</span>
      {Icon && <Icon className={styles.actionIcon} aria-hidden />}
      <span className={styles.stepName}>
        {step.heroClass} {actionName(step, step.actionId)}
      </span>
      <button type="button" className={styles.counterButton} onClick={() => onMove(-1)} disabled={index === 0}>
        ↑
      </button>
      <button type="button" className={styles.counterButton} onClick={() => onMove(1)} disabled={index === count - 1}>
        ↓
      </button>
      <button type="button" className={styles.counterButton} onClick={onRemove} aria-label={`Remove step ${index + 1}`}>
        ×
      </button>
    </li>
  );
}

function moved<Item>(items: Item[], index: number, offset: number) {
  const result = [...items];
  [result[index], result[index + offset]] = [result[index + offset], result[index]];
  return result;
}

export function SolutionWorkspace({ level, solver, onSolverChange, onArchived, onNotice }: SolutionWorkspaceProps) {
  const [busy, setBusy] = useState<string>();

  const { steps, report } = solver;
  const solution = describeSequence(steps);
  const canRun = steps.length > 0 && busy === undefined;

  const changeSteps = (next: SequenceStep[]) => onSolverChange({ steps: next });

  const run = async (label: string, request: () => Promise<void>) => {
    setBusy(label);
    try {
      await request();
    } catch (error) {
      onNotice("error", errorText(error));
    } finally {
      setBusy(undefined);
    }
  };

  const check = () =>
    run("Checking the board…", async () => {
      onSolverChange({ steps, report: await checkSolution({ solution, level }) });
    });

  const archive = () =>
    run("Archiving…", async () => {
      const { id, isNew } = await archivePuzzle({ solution, level });
      onNotice("info", isNew ? `Archived as #${id}.` : `Already archived as #${id}.`);
      onArchived();
    });

  return (
    <div className={styles.workspace}>
      <ActionPicker onAdd={(step) => changeSteps([...steps, step])} />
      <div className={styles.boardColumn}>
        <Board state={puzzleFromLevel(level)} onTileClick={() => {}} />
      </div>
      <aside className={styles.panel}>
        <section className={styles.panelSection}>
          <h2 className={styles.sectionTitle}>Solution</h2>
          {steps.length === 0 ? (
            <p className={styles.muted}>Pick actions on the left, in the order they should be played.</p>
          ) : (
            <ol className={styles.stepList}>
              {steps.map((step, index) => (
                <StepRow
                  key={`${index}-${step.heroClass}-${step.actionId}`}
                  step={step}
                  index={index}
                  count={steps.length}
                  onMove={(offset) => changeSteps(moved(steps, index, offset))}
                  onRemove={() => changeSteps(steps.filter((_, at) => at !== index))}
                />
              ))}
            </ol>
          )}
        </section>
        <section className={styles.panelSection}>
          <div className={styles.optionRow}>
            <button type="button" className={styles.button} onClick={() => changeSteps([])} disabled={steps.length === 0}>
              Clear
            </button>
            <button type="button" className={styles.button} onClick={check} disabled={!canRun}>
              Check this board
            </button>
            <button type="button" className={styles.button} onClick={archive} disabled={!canRun || !report?.passed}>
              Add to archive
            </button>
          </div>
          {busy && <p className={styles.info}>{busy}</p>}
        </section>
        {report && (
          <section className={styles.panelSection}>
            <h2 className={styles.sectionTitle}>{report.passed ? "Passed" : "Failed"}</h2>
            <ul className={styles.report}>
              {report.lines.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}
