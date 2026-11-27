import type { Level } from "@/game/level";

const LEVELS_URL = "/editor/levels/";

export async function loadLevels(): Promise<Level[]> {
  const response = await fetch(LEVELS_URL);
  if (!response.ok) {
    throw new Error(`Could not load levels (${response.status}).`);
  }
  return response.json();
}

export async function saveLevel(level: Level): Promise<string> {
  const response = await fetch(LEVELS_URL, { method: "POST", body: JSON.stringify(level) });
  const result: { path?: string; error?: string } = await response.json();
  if (!response.ok || !result.path) {
    throw new Error(result.error ?? `Could not save the level (${response.status}).`);
  }
  return result.path;
}
