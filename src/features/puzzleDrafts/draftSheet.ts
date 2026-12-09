import { levelFromValue, type Level } from "../../game/level";
import { MONSTER_TEMPLATES } from "../../game/monsters";
import { parseSequence } from "../../game/solver/sequence";

export type PuzzleDraft = {
  key: string;
  approach: string;
  interest?: string;
  spoilers: string[];
  solution: string;
  level: Level;
};

export type DraftSheet = { title: string; drafts: PuzzleDraft[] };

export type Verdict = "good" | "bad";

export type Review = { verdict?: Verdict; comment: string };

export const EMPTY_SHEET: DraftSheet = { title: "Puzzle drafts", drafts: [] };

export const EMPTY_REVIEW: Review = { comment: "" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textAt(record: Record<string, unknown>, key: string, where: string) {
  const value = record[key];
  if (typeof value !== "string") {
    throw new Error(`${where}: "${key}" must be text.`);
  }
  return value;
}

function optionalTextAt(record: Record<string, unknown>, key: string, where: string) {
  return record[key] === undefined ? undefined : textAt(record, key, where);
}

function parseDraft(value: unknown, index: number): PuzzleDraft {
  const where = `Draft ${index + 1}`;
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const spoilers = value.spoilers ?? [];
  if (!Array.isArray(spoilers) || spoilers.some((spoiler) => typeof spoiler !== "string")) {
    throw new Error(`${where}: "spoilers" must be a list of text.`);
  }
  const solution = textAt(value, "solution", where);
  parseSequence(solution);
  return {
    key: textAt(value, "key", where),
    approach: textAt(value, "approach", where),
    interest: optionalTextAt(value, "interest", where),
    spoilers,
    solution,
    level: levelFromValue(value.level),
  };
}

export function parseDraftSheet(value: unknown): DraftSheet {
  if (!isRecord(value) || !Array.isArray(value.drafts)) {
    throw new Error('The drafts file must be an object with a "drafts" list.');
  }
  const title = optionalTextAt(value, "title", "The drafts file") ?? EMPTY_SHEET.title;
  return { title, drafts: value.drafts.map(parseDraft) };
}

export function withDraft(sheet: DraftSheet, draft: Omit<PuzzleDraft, "key">): DraftSheet {
  const key = String(Math.max(0, ...sheet.drafts.map(({ key }) => Number(key) || 0)) + 1);
  return { ...sheet, drafts: [...sheet.drafts, { key, ...draft }] };
}

export function stepCount({ solution }: PuzzleDraft) {
  return parseSequence(solution).length;
}

export function lineup({ level }: PuzzleDraft) {
  const heroes = level.heroes.map(({ heroClass }) => heroClass).join(" & ");
  const monsters = level.monsters.map(({ kind, hp }) => `${MONSTER_TEMPLATES[kind].name} ${hp}`).join(", ");
  return `${heroes} vs ${monsters}`;
}

function draftLine({ key }: PuzzleDraft, { verdict, comment }: Review) {
  const trimmed = comment.trim();
  return `- #${key}: ${verdict ?? "no verdict"}${trimmed ? ` (${trimmed})` : ""}`;
}

export function reviewText(sheet: DraftSheet, reviews: Record<string, Review>) {
  const lines = sheet.drafts.map((draft) => draftLine(draft, reviews[draft.key] ?? EMPTY_REVIEW));
  return [`Puzzle review: ${sheet.title}`, ...lines].join("\n");
}
