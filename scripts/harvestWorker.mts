import { parentPort } from "node:worker_threads";
import type { HeroClass } from "../src/game/heroes";
import type { Level } from "../src/game/level";
import { commonestRejections, fillLevel, fillOptionsFor } from "../src/game/solver/fill";
import { describeInterest, interestOf } from "../src/game/solver/interest";
import type { SequenceStep } from "../src/game/solver/sequence";
import { verifySolution } from "../src/game/solver/verify";

export type HarvestJob = { steps: SequenceStep[]; base: Level; seed: number; timeLimitMs: number; padWith: HeroClass[] };

export type HarvestResult =
  | { found: true; level: Level; steps: SequenceStep[]; interest: string }
  | { found: false; reason: string };

function harvested({ steps, base, seed, timeLimitMs, padWith }: HarvestJob): HarvestResult {
  const result = fillLevel(steps, fillOptionsFor(base, seed, timeLimitMs, { padWith }));
  if (result.level && result.line && verifySolution(result.level, result.steps).passed) {
    return { found: true, level: result.level, steps: result.steps, interest: describeInterest(interestOf(result.level, result.line)) };
  }
  const [[reason] = ["nothing tried"]] = commonestRejections(result);
  return { found: false, reason: result.level ? "the board failed verification" : reason };
}

parentPort?.on("message", (job: HarvestJob) => parentPort?.postMessage(harvested(job)));
