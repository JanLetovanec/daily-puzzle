import type { ReactNode } from "react";
import type { HeroClass } from "@/game/heroes";
import type { Level, Piece } from "@/game/level";
import { MONSTER_TEMPLATES, type MonsterKind } from "@/game/monsters";
import { TERMS } from "@/game/terms";
import { HERO_ICONS, MONSTER_ICONS } from "@/features/puzzle/icons";
import styles from "./LevelEditor.module.css";

export type Tool = { kind: "select" } | { kind: "erase" } | { kind: "place"; piece: Piece };

type PaletteEntry = { label: string; detail: string; tool: Tool; icon?: ReactNode };

const HERO_CLASSES: HeroClass[] = ["Fighter", "Priest", "Rogue", "Pyromancer", "Tempestarius", "Cryophant", "Lithurge"];

const MONSTER_KINDS = Object.keys(MONSTER_TEMPLATES) as MonsterKind[];

const EDIT_ENTRIES: PaletteEntry[] = [
  { label: "Select", detail: "edit tokens & statuses", tool: { kind: "select" } },
  { label: "Erase", detail: "unit first · or right-click", tool: { kind: "erase" } },
];

const WALL_ENTRY: PaletteEntry = {
  label: "Wall",
  detail: "blocks moves and sight",
  tool: { kind: "place", piece: { kind: "wall" } },
  icon: <span className={styles.wallSwatch} />,
};

const FOG_ENTRY: PaletteEntry = {
  label: "Fog",
  detail: "hides sight both ways · adds Darkness",
  tool: { kind: "place", piece: { kind: "fog" } },
  icon: <span className={styles.fogSwatch} />,
};

function heroEntry(heroClass: HeroClass, level: Level): PaletteEntry {
  const HeroIcon = HERO_ICONS[heroClass];
  const isPlaced = level.heroes.some((hero) => hero.heroClass === heroClass);
  return {
    label: heroClass,
    detail: isPlaced ? "placed - click to move" : "not placed",
    tool: { kind: "place", piece: { kind: "hero", heroClass } },
    icon: <HeroIcon className={styles.heroIcon} aria-hidden />,
  };
}

function monsterEntry(monsterKind: MonsterKind): PaletteEntry {
  const { name, hp, gimmick } = MONSTER_TEMPLATES[monsterKind];
  const MonsterIcon = MONSTER_ICONS[monsterKind];
  return {
    label: name,
    detail: `${hp} HP · ${TERMS[gimmick].name}`,
    tool: { kind: "place", piece: { kind: "monster", monsterKind } },
    icon: <MonsterIcon className={styles.monsterIcon} aria-hidden />,
  };
}

function sameTool(a: Tool, b: Tool) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function Palette({ level, tool, onPick }: { level: Level; tool: Tool; onPick: (tool: Tool) => void }) {
  const groups = [
    { title: "Edit", entries: EDIT_ENTRIES },
    { title: "Heroes", entries: HERO_CLASSES.map((heroClass) => heroEntry(heroClass, level)) },
    { title: "Monsters", entries: MONSTER_KINDS.map(monsterEntry) },
    { title: "Terrain", entries: [WALL_ENTRY, FOG_ENTRY] },
  ];

  return (
    <nav className={styles.palette} aria-label="Pieces">
      {groups.map(({ title, entries }) => (
        <section key={title} className={styles.paletteGroup}>
          <h2 className={styles.sectionTitle}>{title}</h2>
          {entries.map(({ label, detail, tool: entryTool, icon }) => (
            <button
              key={label}
              type="button"
              className={sameTool(tool, entryTool) ? styles.paletteItemActive : styles.paletteItem}
              onClick={() => onPick(entryTool)}
            >
              <span className={styles.paletteIcon}>{icon}</span>
              <span className={styles.paletteText}>
                {label}
                <small className={styles.muted}>{detail}</small>
              </span>
            </button>
          ))}
        </section>
      ))}
    </nav>
  );
}
