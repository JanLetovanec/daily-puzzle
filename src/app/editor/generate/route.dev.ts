import { parseGenerationRequest, type GenerationResult } from "@/features/editor/solverRequests";
import { commonestRejections, fillLevel, fillOptionsFor } from "@/game/solver/fill";
import { verificationReport } from "@/game/solver/report";
import { parseSequence } from "@/game/solver/sequence";
import { verifySolution } from "@/game/solver/verify";

const SHOWN_REJECTIONS = 5;

export async function POST(request: Request) {
  try {
    const { solution, base, seconds, monsters } = parseGenerationRequest(await request.json());
    const steps = parseSequence(solution);
    const seed = Math.floor(Math.random() * 2 ** 31);
    const filled = fillLevel(steps, fillOptionsFor(base, seed, seconds * 1000, monsters));
    const verification = filled.level && verifySolution(filled.level, steps);
    const result: GenerationResult = {
      level: filled.level,
      seed,
      attempts: filled.attempts,
      report: verification && { passed: verification.passed, lines: verificationReport(verification, steps) },
      problems: filled.problems,
      rejections: commonestRejections(filled).slice(0, SHOWN_REJECTIONS),
    };
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
