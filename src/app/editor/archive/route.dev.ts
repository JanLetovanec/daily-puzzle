import { parseSolutionRequest, type Archived } from "@/features/editor/solverRequests";
import { addToArchive, readArchive } from "@/game/puzzles/archiveFile";
import { verificationReport } from "@/game/solver/report";
import { describeSequence, parseSequence } from "@/game/solver/sequence";
import { verifySolution } from "@/game/solver/verify";

function failed(error: unknown, status = 400) {
  return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status });
}

export async function GET() {
  try {
    return Response.json(await readArchive());
  } catch (error) {
    return failed(error, 500);
  }
}

export async function POST(request: Request) {
  try {
    const { solution, level } = parseSolutionRequest(await request.json());
    const steps = parseSequence(solution);
    const verification = verifySolution(level, steps);
    if (!verification.passed) {
      const failures = verificationReport(verification, steps).filter((line) => line.startsWith("✗"));
      return failed(`Not archived, it does not pass: ${failures.join(" ")}`);
    }
    const today = new Date().toISOString().slice(0, 10);
    const entry = { addedOn: today, generator: "Hand-made" as const, solution: describeSequence(steps), level };
    const { puzzle, isNew } = await addToArchive(entry);
    const archived: Archived = { id: puzzle.id, isNew };
    return Response.json(archived);
  } catch (error) {
    return failed(error);
  }
}
