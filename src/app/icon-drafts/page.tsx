import type { Metadata } from "next";
import { IconDrafts } from "@/features/iconDrafts/IconDrafts";

export const metadata: Metadata = { title: "Icon Drafts" };

export default function IconDraftsPage() {
  return <IconDrafts />;
}
