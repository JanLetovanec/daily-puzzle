import type { Position } from "./board";
import type { PuzzleState } from "./puzzle";

export type StepCause =
  | { kind: "walk" | "push"; unitId: string }
  | { kind: "shove"; unitIds: string[] }
  | { kind: "teleport"; unitId: string; from: Position }
  | { kind: "blocked"; unitId: string; direction: Position }
  | { kind: "strike"; unitId: string; target: Position }
  | { kind: "burst"; position: Position }
  | { kind: "pay" | "attack" | "effect" };

export type Step = { state: PuzzleState; cause: StepCause };

let recording: Step[] | undefined;

export function checkpoint(state: PuzzleState, cause: StepCause): PuzzleState {
  recording?.push({ state, cause });
  return state;
}

export function recordSteps(run: () => PuzzleState): Step[] {
  const outer = recording;
  const steps: Step[] = [];
  recording = steps;
  try {
    const final = run();
    const cause = steps.at(-1)?.cause ?? { kind: "effect" };
    return [...steps.slice(0, -1), { state: final, cause }];
  } finally {
    recording = outer;
  }
}

export function unrecorded<Result>(run: () => Result): Result {
  const outer = recording;
  recording = undefined;
  try {
    return run();
  } finally {
    recording = outer;
  }
}
