import { readDraftSheet } from "@/features/puzzleDrafts/draftsFile";

export const dynamic = "force-static";

export async function GET() {
  try {
    return Response.json(await readDraftSheet());
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 404 });
  }
}
