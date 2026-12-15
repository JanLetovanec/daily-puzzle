import { readFile } from "node:fs/promises";
import path from "node:path";
import type { DraftGroup, DraftSheet, IconKind } from "@/features/iconDrafts/draftSheet";

const DRAFTS_DIRECTORY = path.join(process.cwd(), "icon-drafts");
const ASSETS_DIRECTORY = path.join(process.cwd(), "src", "assets");

type ManifestVariant = { key: string; file: string; note?: string; recommended?: boolean };

type ManifestGroup = { name: string; kind: IconKind; compare?: string[]; variants?: ManifestVariant[] };

type Manifest = { title: string; groups: ManifestGroup[] };

const NO_DRAFTS: DraftSheet = { title: "No icon drafts", groups: [] };

export const dynamic = "force-static";

function isMissingFile(error: unknown) {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

async function resolvedGroup({ name, kind, compare = [], variants = [] }: ManifestGroup): Promise<DraftGroup> {
  return {
    name,
    kind,
    compare: await Promise.all(
      compare.map(async (file) => ({
        name: path.basename(file, ".svg"),
        svg: await readFile(path.join(ASSETS_DIRECTORY, file), "utf8"),
      })),
    ),
    variants: await Promise.all(
      variants.map(async ({ file, ...variant }) => ({
        ...variant,
        svg: await readFile(path.join(DRAFTS_DIRECTORY, file), "utf8"),
      })),
    ),
  };
}

export async function GET() {
  try {
    const manifest: Manifest = JSON.parse(await readFile(path.join(DRAFTS_DIRECTORY, "drafts.json"), "utf8"));
    const sheet: DraftSheet = { title: manifest.title, groups: await Promise.all(manifest.groups.map(resolvedGroup)) };
    return Response.json(sheet);
  } catch (error) {
    if (isMissingFile(error)) {
      return Response.json(NO_DRAFTS);
    }
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
