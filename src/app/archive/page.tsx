import type { Metadata } from "next";
import { ArchiveList } from "@/features/archive/ArchiveList";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Puzzle Archive" };

export default function ArchivePage() {
  return (
    <main className={styles.main}>
      <ArchiveList />
    </main>
  );
}
