import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { archiveText, parseArchive, withArchived, type ArchivedPuzzle } from "./archive";

const ARCHIVE_FILE = path.join(process.cwd(), "src", "game", "puzzles", "archive.json");

export async function readArchive() {
  return parseArchive(JSON.parse(await readFile(ARCHIVE_FILE, "utf8")));
}

export async function addToArchive(entry: Omit<ArchivedPuzzle, "id">) {
  const addition = withArchived(await readArchive(), entry);
  if (addition.isNew) {
    await writeFile(ARCHIVE_FILE, archiveText(addition.archive));
  }
  return addition;
}
