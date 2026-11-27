import { levelFromValue, type Level } from "@/game/level";
import type { ArchivedPuzzle } from "@/game/puzzles/archive";

export type SolverReport = { passed: boolean; lines: string[] };

export type GenerationRequest = { solution: string; base: Level; seconds: number; monsters: number };

export type GenerationResult = {
  level?: Level;
  seed: number;
  attempts: number;
  report?: SolverReport;
  problems: string[];
  rejections: [string, number][];
};

export type SolutionRequest = { solution: string; level: Level };

export type Archived = { id: string; isNew: boolean };

const GENERATE_URL = "/editor/generate/";
const CHECK_URL = "/editor/check/";
const ARCHIVE_URL = "/editor/archive/";
const MAX_SECONDS = 120;
const MAX_MONSTERS = 6;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function recordOf(value: unknown) {
  if (!isRecord(value)) {
    throw new Error("Expected a JSON object.");
  }
  return value;
}

function textAt(record: Record<string, unknown>, key: string) {
  const value = record[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`"${key}" must be text.`);
  }
  return value;
}

function wholeNumberAt(record: Record<string, unknown>, key: string, max: number) {
  const value = record[key];
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > max) {
    throw new Error(`"${key}" must be a whole number from 1 to ${max}.`);
  }
  return value;
}

export function parseGenerationRequest(value: unknown): GenerationRequest {
  const record = recordOf(value);
  return {
    solution: textAt(record, "solution"),
    base: levelFromValue(record.base),
    seconds: wholeNumberAt(record, "seconds", MAX_SECONDS),
    monsters: wholeNumberAt(record, "monsters", MAX_MONSTERS),
  };
}

export function parseSolutionRequest(value: unknown): SolutionRequest {
  const record = recordOf(value);
  return { solution: textAt(record, "solution"), level: levelFromValue(record.level) };
}

async function resultOf<Result>(response: Response): Promise<Result> {
  const result = await response.json();
  if (!response.ok) {
    throw new Error(isRecord(result) && typeof result.error === "string" ? result.error : `Failed (${response.status}).`);
  }
  return result;
}

function post<Result>(url: string, body: unknown) {
  return fetch(url, { method: "POST", body: JSON.stringify(body) }).then((response) => resultOf<Result>(response));
}

export function generateBoard(request: GenerationRequest) {
  return post<GenerationResult>(GENERATE_URL, request);
}

export function checkSolution(request: SolutionRequest) {
  return post<SolverReport>(CHECK_URL, request);
}

export function archivePuzzle(request: SolutionRequest) {
  return post<Archived>(ARCHIVE_URL, request);
}

export async function loadArchive() {
  return resultOf<ArchivedPuzzle[]>(await fetch(ARCHIVE_URL));
}
