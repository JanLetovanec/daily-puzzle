import { DailyPuzzle } from "@/features/puzzle/DailyPuzzle";
import styles from "./page.module.css";

export default function Home() {
  return (
    <main className={styles.main}>
      <DailyPuzzle>
        <h1 className={styles.title}>Daily Puzzle</h1>
      </DailyPuzzle>
    </main>
  );
}
