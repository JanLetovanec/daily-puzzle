"use client";

import { useState } from "react";
import { HERO_TEMPLATES, type HeroClass } from "@/game/heroes";
import { emptyLevel, puzzleFromLevel, type Level } from "@/game/level";
import { ACTION_TRAITS, AIM_DIRECTIONS, sequenceProblems } from "@/game/solver/feasibility";
import { generateSequences } from "@/game/solver/generate";
import { actionName } from "@/game/solver/moves";
import { describeSequence, directionName, type SequenceStep } from "@/game/solver/sequence";
import { Board } from "@/features/puzzle/Board";
import { ACTION_ICONS } from "@/features/puzzle/icons";
import styles from "./LevelEditor.module.css";
import { archivePuzzle, checkSolution, generateBoard, type SolverReport } from "./solverRequests";

export type SolverState = { steps: SequenceStep[]; report?: SolverReport };

export type NoticeTone = "info" | "error";

type GenerateWorkspaceProps = {
  level: Level;
  solver: SolverState;
  onSolverChange: (solver: SolverState) => void;
  onLevelGenerated: (level: Level) => void;
  onArchived: () => void;
  onNotice: (tone: NoticeTone, text: string) => void;
};

const HERO_CLASSES = Object.keys(HERO_TEMPLATES) as HeroClass[];
const SUGGESTION_ATTEMPTS = 10_000;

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
  onChange: (step: SequenceStep) => void;
  onMove: (offset: number) => void;
  onRemove: () => void;
};

function StepRow({ step, index, count, onChange, onMove, onRemove }: StepRowProps) {
  const { aim } = ACTION_TRAITS[step.actionId];
  const directions = aim === "self" ? [] : AIM_DIRECTIONS[aim];
  const Icon = ACTION_ICONS[step.actionId];
  const chooseDirection = (name: string) => {
    const direction = directions.find((candidate) => directionName(candidate) === name);
    onChange(direction ? { ...step, direction } : { heroClass: step.heroClass, actionId: step.actionId });
  };
  return (
    <li className={styles.stepRow}>
      <span className={styles.stepNumber}>{index + 1}.</span>
      {Icon && <Icon className={styles.actionIcon} aria-hidden />}
      <span className={styles.stepName}>
        {step.heroClass} {actionName(step, step.actionId)}
      </span>
      {directions.length > 0 && (
        <select
          className={styles.stepSelect}
          value={step.direction ? directionName(step.direction) : ""}
          onChange={(event) => chooseDirection(event.target.value)}
          aria-label={`Direction of step ${index + 1}`}
        >
          <option value="">any way</option>
          {directions.map((direction) => (
            <option key={directionName(direction)} value={directionName(direction)}>
              {directionName(direction)}
            </option>
          ))}
        </select>
      )}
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

function failureReport(problems: string[], rejections: [string, number][], attempts: number): SolverReport {
  const tried = attempts > 0 ? [`✗ No board found in ${attempts} attempts. Most common reasons:`] : [];
  return {
    passed: false,
    lines: [
      ...problems.map((problem) => `✗ ${problem}`),
      ...tried,
      ...rejections.map(([reason, count]) => `    ${count}× ${reason}`),
    ],
  };
}

export function GenerateWorkspace({
  level,
  solver,
  onSolverChange,
  onLevelGenerated,
  onArchived,
  onNotice,
}: GenerateWorkspaceProps) {
  const [stepCount, setStepCount] = useState(4);
  const [seconds, setSeconds] = useState(20);
  const [monsters, setMonsters] = useState(3);
  const [keepsBoard, setKeepsBoard] = useState(false);
  const [busy, setBusy] = useState<string>();

  const { steps, report } = solver;
  const solution = describeSequence(steps);
  const problems = sequenceProblems(steps);
  const canRun = steps.length > 0 && problems.length === 0 && busy === undefined;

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

  const suggest = () => {
    const { sequences } = generateSequences({
      minSteps: stepCount,
      maxSteps: stepCount,
      heroClasses: HERO_CLASSES,
      mustUse: steps,
      count: 1,
      seed: Math.floor(Math.random() * 2 ** 31),
      maxAttempts: SUGGESTION_ATTEMPTS,
    });
    const [suggestion] = sequences;
    if (suggestion) {
      changeSteps(suggestion);
    } else {
      onNotice("error", `No ${stepCount}-step sequence with these actions passes the obvious checks.`);
    }
  };

  const generate = () =>
    run(`Generating a board (up to ${seconds}s)…`, async () => {
      const base = keepsBoard ? level : emptyLevel(level.date);
      const result = await generateBoard({ solution, base, seconds, monsters });
      if (result.level) {
        onLevelGenerated(result.level);
        onNotice("info", `Board found after ${result.attempts} attempts (seed ${result.seed}).`);
      }
      onSolverChange({ steps, report: result.report ?? failureReport(result.problems, result.rejections, result.attempts) });
    });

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
                  onChange={(changed) => changeSteps(steps.map((kept, at) => (at === index ? changed : kept)))}
                  onMove={(offset) => changeSteps(moved(steps, index, offset))}
                  onRemove={() => changeSteps(steps.filter((_, at) => at !== index))}
                />
              ))}
            </ol>
          )}
          {problems.map((problem) => (
            <p key={problem} className={styles.warning}>
              {problem}
            </p>
          ))}
        </section>
        <section className={styles.panelSection}>
          <div className={styles.optionRow}>
            <label className={styles.field}>
              Steps
              <input
                type="number"
                className={styles.numberInput}
                min={1}
                max={12}
                value={stepCount}
                onChange={(event) => setStepCount(Number(event.target.value))}
              />
            </label>
            <button type="button" className={styles.button} onClick={suggest} disabled={busy !== undefined}>
              Suggest a sequence
            </button>
            <button type="button" className={styles.button} onClick={() => changeSteps([])} disabled={steps.length === 0}>
              Clear
            </button>
          </div>
          <div className={styles.optionRow}>
            <label className={styles.field}>
              Seconds
              <input
                type="number"
                className={styles.numberInput}
                min={1}
                max={120}
                value={seconds}
                onChange={(event) => setSeconds(Number(event.target.value))}
              />
            </label>
            <label className={styles.field}>
              Monsters
              <input
                type="number"
                className={styles.numberInput}
                min={1}
                max={6}
                value={monsters}
                onChange={(event) => setMonsters(Number(event.target.value))}
              />
            </label>
            <label className={styles.checkRow}>
              <input type="checkbox" checked={keepsBoard} onChange={(event) => setKeepsBoard(event.target.checked)} />
              Build on this board
            </label>
          </div>
          <div className={styles.optionRow}>
            <button type="button" className={styles.button} onClick={generate} disabled={!canRun}>
              Generate board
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
