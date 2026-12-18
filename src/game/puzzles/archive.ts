import { levelFromValue, type Level } from "../level";
import { parseSequence } from "../solver/sequence";

export const GENERATORS = ["Random sequence", "Given sequence", "Overwatch line motif", "Hand-made"] as const;

export type Generator = (typeof GENERATORS)[number];

export const ARCHIVE_LABELS = ["hard"] as const;

export type ArchiveLabel = (typeof ARCHIVE_LABELS)[number];

export type ArchivedPuzzle = {
  id: string;
  name?: string;
  addedOn: string;
  generator: Generator;
  label?: ArchiveLabel;
  solution: string;
  level: Level;
};

export type ArchiveAddition = { archive: ArchivedPuzzle[]; puzzle: ArchivedPuzzle; isNew: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textAt(record: Record<string, unknown>, key: string, index: number) {
  const value = record[key];
  if (typeof value !== "string") {
    throw new Error(`Archive entry ${index + 1}: "${key}" must be text.`);
  }
  return value;
}

function isGenerator(value: string): value is Generator {
  return GENERATORS.some((generator) => generator === value);
}

function generatorAt(record: Record<string, unknown>, index: number) {
  const generator = textAt(record, "generator", index);
  if (!isGenerator(generator)) {
    throw new Error(`Archive entry ${index + 1}: "generator" must be one of ${GENERATORS.join(", ")}.`);
  }
  return generator;
}

export function isArchiveLabel(value: string): value is ArchiveLabel {
  return ARCHIVE_LABELS.some((label) => label === value);
}

function nameAt(record: Record<string, unknown>, index: number) {
  return record.name === undefined ? {} : { name: textAt(record, "name", index) };
}

function labelAt(record: Record<string, unknown>, index: number) {
  if (record.label === undefined) {
    return {};
  }
  const label = textAt(record, "label", index);
  if (!isArchiveLabel(label)) {
    throw new Error(`Archive entry ${index + 1}: "label" must be one of ${ARCHIVE_LABELS.join(", ")}.`);
  }
  return { label };
}

function parseEntry(value: unknown, index: number): ArchivedPuzzle {
  if (!isRecord(value)) {
    throw new Error(`Archive entry ${index + 1} must be an object.`);
  }
  const solution = textAt(value, "solution", index);
  parseSequence(solution);
  return {
    id: textAt(value, "id", index),
    ...nameAt(value, index),
    addedOn: textAt(value, "addedOn", index),
    generator: generatorAt(value, index),
    ...labelAt(value, index),
    solution,
    level: levelFromValue(value.level),
  };
}

export function parseArchive(value: unknown): ArchivedPuzzle[] {
  if (!Array.isArray(value)) {
    throw new Error("The archive must be a list.");
  }
  return value.map(parseEntry);
}

function boardKey({ heroes, monsters, tiles, walls }: Level) {
  return JSON.stringify({ heroes, monsters, tiles, walls });
}

export function withArchived(archive: ArchivedPuzzle[], entry: Omit<ArchivedPuzzle, "id">): ArchiveAddition {
  const existing = archive.find(
    (puzzle) => puzzle.solution === entry.solution && boardKey(puzzle.level) === boardKey(entry.level),
  );
  if (existing) {
    return { archive, puzzle: existing, isNew: false };
  }
  const id = String(Math.max(0, ...archive.map((puzzle) => Number(puzzle.id) || 0)) + 1);
  const puzzle = { id, ...entry };
  return { archive: [...archive, puzzle], puzzle, isNew: true };
}

export function shortTitle({ id, name }: ArchivedPuzzle) {
  return name ?? `#${id}`;
}

export function archiveText(archive: ArchivedPuzzle[]) {
  return `${JSON.stringify(archive, null, 2).replaceAll("\n", "\r\n")}\r\n`;
}
