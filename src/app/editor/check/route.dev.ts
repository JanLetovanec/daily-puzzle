import { parseSolutionRequest, type SolverReport } from "@/features/editor/solverRequests";
import { verificationReport } from "@/game/solver/report";
import { parseSequence } from "@/game/solver/sequence";
import { verifySolution } from "@/game/solver/verify";

export async function POST(request: Request) {
  try {
    const { solution, level } = parseSolutionRequest(await request.json());
    const steps = parseSequence(solution);
    const verification = verifySolution(level, steps);
    const report: SolverReport = { passed: verification.passed, lines: verificationReport(verification, steps) };
    return Response.json(report);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
