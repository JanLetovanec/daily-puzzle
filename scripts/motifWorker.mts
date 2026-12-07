import { parentPort } from "node:worker_threads";
import type { HeroClass } from "../src/game/heroes";
import type { Level } from "../src/game/level";
import { commonestRejections, fillLevel, fillOptionsFor } from "../src/game/solver/fill";
import { describeInterest, interestOf } from "../src/game/solver/interest";
import { overwatchLinePlan } from "../src/game/solver/overwatchLine";
import { mulberry32 } from "../src/game/solver/random";
import type { SequenceStep } from "../src/game/solver/sequence";
import { verifySolution } from "../src/game/solver/verify";

export type MotifJob = { seed: number; timeLimitMs: number; heroClasses: HeroClass[]; steps: number; date: string };

export type MotifResult =
  | { found: true; level: Level; steps: SequenceStep[]; plan: string; interest: string }
  | { found: false; plan?: string; reason: string };

function withoutRoles(steps: SequenceStep[]): SequenceStep[] {
  return steps.map(({ heroClass, actionId, direction }) => (direction ? { heroClass, actionId, direction } : { heroClass, actionId }));
}

function harvested({ seed, timeLimitMs, heroClasses, steps, date }: MotifJob): MotifResult {
  const plan = overwatchLinePlan(mulberry32(seed), { heroClasses, steps, date });
  if (!plan) {
    return { found: false, reason: "no plan fits the party" };
  }
  const result = fillLevel(plan.steps, {
    ...fillOptionsFor(plan.base, seed, timeLimitMs, { padWith: plan.party }),
    motif: plan.check,
    preferredMoves: plan.preferredMoves,
  });
  if (!result.level || !result.line) {
    const [[reason] = ["nothing tried"]] = commonestRejections(result);
    return { found: false, plan: plan.summary, reason };
  }
  const broken = plan.check.brokenWhenSolved(result.level);
  if (broken) {
    return { found: false, plan: plan.summary, reason: `after polishing: ${broken}` };
  }
  const solution = withoutRoles(result.steps);
  if (!verifySolution(result.level, solution).passed) {
    return { found: false, plan: plan.summary, reason: "the board failed verification" };
  }
  const interest = describeInterest(interestOf(result.level, result.line));
  return { found: true, level: result.level, steps: solution, plan: plan.summary, interest };
}

parentPort?.on("message", (job: MotifJob) => parentPort?.postMessage(harvested(job)));
