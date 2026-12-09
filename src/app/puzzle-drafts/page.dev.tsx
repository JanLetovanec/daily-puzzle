import type { Metadata } from "next";
import { PuzzleDrafts } from "@/features/puzzleDrafts/PuzzleDrafts";

export const metadata: Metadata = { title: "Puzzle Drafts" };

export default function PuzzleDraftsPage() {
  return <PuzzleDrafts />;
}
