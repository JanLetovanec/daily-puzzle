import { parseArchive } from "./archive";
import archiveJson from "./archive.json";

export const ARCHIVE = parseArchive(archiveJson);

export function archivedPuzzle(id: string | null) {
  return ARCHIVE.find((puzzle) => puzzle.id === id);
}
