import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { EMPTY_SHEET, parseDraftSheet, withDraft, type PuzzleDraft } from "./draftSheet";

const DRAFTS_DIRECTORY = path.join(process.cwd(), "puzzle-drafts");
const DRAFTS_FILE = path.join(DRAFTS_DIRECTORY, "drafts.json");

function isMissingFile(error: unknown) {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

export async function readDraftSheet() {
  try {
    return parseDraftSheet(JSON.parse(await readFile(DRAFTS_FILE, "utf8")));
  } catch (error) {
    if (isMissingFile(error)) {
      return EMPTY_SHEET;
    }
    throw error;
  }
}

export async function addDraft(draft: Omit<PuzzleDraft, "key">) {
  const sheet = withDraft(await readDraftSheet(), draft);
  await mkdir(DRAFTS_DIRECTORY, { recursive: true });
  await writeFile(DRAFTS_FILE, `${JSON.stringify(sheet, null, 2).replaceAll("\n", "\r\n")}\r\n`);
  return sheet.drafts[sheet.drafts.length - 1].key;
}
