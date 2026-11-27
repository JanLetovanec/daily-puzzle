import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { levelJson, parseLevel } from "@/game/level";

const LEVELS_DIRECTORY = path.join(process.cwd(), "src", "game", "puzzles", "levels");

function levelPath(date: string) {
  return path.join(LEVELS_DIRECTORY, `${date}.json`);
}

export async function GET() {
  await mkdir(LEVELS_DIRECTORY, { recursive: true });
  const files = (await readdir(LEVELS_DIRECTORY)).filter((file) => file.endsWith(".json")).sort();
  const levels = await Promise.all(
    files.map(async (file) => parseLevel(await readFile(path.join(LEVELS_DIRECTORY, file), "utf8"))),
  );
  return Response.json(levels);
}

export async function POST(request: Request) {
  try {
    const level = parseLevel(await request.text());
    await mkdir(LEVELS_DIRECTORY, { recursive: true });
    await writeFile(levelPath(level.date), `${levelJson(level).replaceAll("\n", "\r\n")}\r\n`);
    return Response.json({ path: path.relative(process.cwd(), levelPath(level.date)) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
