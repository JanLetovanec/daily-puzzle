import Link from "next/link";
import { ScenarioPicker } from "@/features/home/ScenarioPicker";
import styles from "./page.module.css";

const isDevelopment = process.env.NODE_ENV === "development";

export default function Home() {
  return (
    <main className={styles.main}>
      <h1 className={styles.title}>One turn dungeon</h1>
      <nav className={styles.menu}>
        <Link href="/play/" className={styles.entry}>
          Daily puzzle
        </Link>
        <ScenarioPicker buttonClassName={styles.entry} />
        <Link href="/archive/" className={styles.entry}>
          Archive
        </Link>
        <Link href="/icon-drafts/" className={styles.entry}>
          Icon drafts
        </Link>
        <Link href="/puzzle-drafts/" className={styles.entry}>
          Puzzle drafts
        </Link>
        {isDevelopment && (
          <Link href="/editor/" className={styles.entry}>
            Level editor
          </Link>
        )}
      </nav>
    </main>
  );
}
