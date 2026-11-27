"use client";

import { useEffect, useState } from "react";
import { samePosition, type Position } from "@/game/board";
import {
  emptyLevel,
  eraseTopmost,
  levelJson,
  levelProblems,
  parseLevel,
  placePiece,
  puzzleFromLevel,
  type Level,
} from "@/game/level";
import { Board } from "@/features/puzzle/Board";
import type { Detail } from "@/features/puzzle/RuleDetails";
import { PuzzleBoard } from "@/features/puzzle/PuzzleBoard";
import { DetailsBox, EditPanel } from "./EditPanel";
import { loadLevels, saveLevel } from "./levelFiles";
import styles from "./LevelEditor.module.css";
import { Palette, type Tool } from "./Palette";

type Mode = "edit" | "play";

type Notice = { tone: "info" | "error"; text: string };

function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function LevelEditor() {
  const [level, setLevel] = useState(() => emptyLevel(today()));
  const [loadedDate, setLoadedDate] = useState<string>();
  const [savedLevels, setSavedLevels] = useState<Level[]>([]);
  const [tool, setTool] = useState<Tool>({ kind: "select" });
  const [selectedTile, setSelectedTile] = useState<Position>();
  const [mode, setMode] = useState<Mode>("edit");
  const [pastedJson, setPastedJson] = useState<string>();
  const [notice, setNotice] = useState<Notice>();
  const [detail, setDetail] = useState<Detail>();

  const problems = levelProblems(level);
  const puzzle = puzzleFromLevel(level);
  const overwrites = savedLevels.some((saved) => saved.date === level.date) && loadedDate !== level.date;

  const refreshSavedLevels = () =>
    loadLevels()
      .then(setSavedLevels)
      .catch((error: unknown) => setNotice({ tone: "error", text: errorText(error) }));

  useEffect(() => {
    refreshSavedLevels();
  }, []);

  const openLevel = (next: Level, date?: string) => {
    setLevel(next);
    setLoadedDate(date);
    setSelectedTile(undefined);
    setMode("edit");
  };

  const handleTileClick = (position: Position) => {
    switch (tool.kind) {
      case "select":
        setSelectedTile(selectedTile && samePosition(selectedTile, position) ? undefined : position);
        return;
      case "erase":
        setLevel(eraseTopmost(level, position));
        return;
      case "place":
        setLevel(placePiece(level, tool.piece, position));
        setSelectedTile(position);
        setTool({ kind: "select" });
    }
  };

  const save = async () => {
    try {
      const path = await saveLevel(level);
      setLoadedDate(level.date);
      setNotice({ tone: "info", text: `Saved ${path}` });
      await refreshSavedLevels();
    } catch (error) {
      setNotice({ tone: "error", text: errorText(error) });
    }
  };

  const copyJson = async () => {
    await navigator.clipboard.writeText(levelJson(level));
    setNotice({ tone: "info", text: "Level JSON copied." });
  };

  const loadPastedJson = () => {
    try {
      openLevel(parseLevel(pastedJson ?? ""));
      setPastedJson(undefined);
      setNotice({ tone: "info", text: "Level loaded from JSON." });
    } catch (error) {
      setNotice({ tone: "error", text: errorText(error) });
    }
  };

  const loadSaved = (date: string) => {
    const saved = savedLevels.find((candidate) => candidate.date === date);
    if (saved) {
      openLevel(saved, date);
      setNotice({ tone: "info", text: `Loaded ${date}.` });
    }
  };

  return (
    <div className={styles.editor}>
      <header className={styles.toolbar}>
        <h1 className={styles.title}>Level Editor</h1>
        <label className={styles.field}>
          Date
          <input
            type="date"
            className={styles.input}
            value={level.date}
            onChange={(event) => setLevel({ ...level, date: event.target.value })}
          />
        </label>
        <div className={styles.modeSwitch} role="group" aria-label="Mode">
          {(["edit", "play"] as Mode[]).map((option) => (
            <button
              key={option}
              type="button"
              className={mode === option ? styles.modeActive : styles.mode}
              onClick={() => setMode(option)}
            >
              {option === "edit" ? "Edit" : "Play-test"}
            </button>
          ))}
        </div>
        <div className={styles.spacer} />
        <select
              className={styles.input}
              value=""
              onChange={(event) => loadSaved(event.target.value)}
              aria-label="Load a saved level"
            >
              <option value="" disabled>
                Load saved…
              </option>
              {savedLevels.map((saved) => (
                <option key={saved.date} value={saved.date}>
                  {saved.date}
                </option>
              ))}
        </select>
        <button type="button" className={styles.button} onClick={save} disabled={problems.length > 0}>
          {overwrites ? `Overwrite ${level.date}` : "Save"}
        </button>
        <button type="button" className={styles.button} onClick={() => openLevel(emptyLevel(today()))}>
          New
        </button>
        <button type="button" className={styles.button} onClick={copyJson}>
          Copy JSON
        </button>
        <button type="button" className={styles.button} onClick={() => setPastedJson(pastedJson === undefined ? "" : undefined)}>
          Paste JSON
        </button>
      </header>

      {pastedJson !== undefined && (
        <div className={styles.pasteBox}>
          <textarea
            className={styles.pasteArea}
            value={pastedJson}
            onChange={(event) => setPastedJson(event.target.value)}
            placeholder="Paste a level's JSON here"
            autoFocus
          />
          <button type="button" className={styles.button} onClick={loadPastedJson} disabled={pastedJson.trim() === ""}>
            Load
          </button>
        </div>
      )}

      {(notice || problems.length > 0) && (
        <div className={styles.notices}>
          {notice && <p className={notice.tone === "error" ? styles.error : styles.info}>{notice.text}</p>}
          {problems.map((problem) => (
            <p key={problem} className={styles.warning}>
              {problem}
            </p>
          ))}
        </div>
      )}

      {mode === "edit" ? (
        <div className={styles.workspace}>
          <Palette level={level} tool={tool} onPick={setTool} />
          <div className={styles.boardColumn}>
            <Board
              state={puzzle}
              selectedTile={selectedTile}
              selectedUnitId={selectedTile && puzzle.heroes.find((hero) => samePosition(hero.position, selectedTile))?.id}
              onTileClick={handleTileClick}
              onTileRightClick={(position) => setLevel(eraseTopmost(level, position))}
            />
            <DetailsBox detail={detail} onDetailClick={setDetail} />
          </div>
          {selectedTile ? (
            <EditPanel level={level} tile={selectedTile} onChange={setLevel} onDetailClick={setDetail} />
          ) : (
            <aside className={styles.panel}>
              <p className={styles.muted}>Pick a piece and click tiles to place it; right-click erases. Select a tile to edit its tokens.</p>
            </aside>
          )}
        </div>
      ) : (
        <div className={styles.playArea}>
          <PuzzleBoard startingPuzzle={puzzle}>
            <span className={styles.muted}>Play-testing {level.date}</span>
          </PuzzleBoard>
        </div>
      )}
    </div>
  );
}
