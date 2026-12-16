import Link from "next/link";
import { DailyPuzzle } from "@/features/puzzle/DailyPuzzle";
import styles from "./page.module.css";

export default function PlayPage() {
  return (
    <main className={styles.main}>
      <DailyPuzzle>
        <div className={styles.heading}>
          <h1 className={styles.title}>One turn dungeon</h1>
          <nav className={styles.links}>
            <Link href="/" className={styles.archiveButton}>
              Menu
            </Link>
            <Link href="/archive/" className={styles.archiveButton}>
              Archive
            </Link>
          </nav>
        </div>
      </DailyPuzzle>
    </main>
  );
}
