import type { Metadata } from "next";
import { LevelEditor } from "@/features/editor/LevelEditor";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Level Editor" };

export default function EditorPage() {
  return (
    <main className={styles.main}>
      <LevelEditor />
    </main>
  );
}
