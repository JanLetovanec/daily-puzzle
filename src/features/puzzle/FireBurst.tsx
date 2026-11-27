import type { CSSProperties } from "react";
import { adjacentPositions, type Position } from "@/game/board";
import styles from "./FireBurst.module.css";

const REACH_DELAY_MS = 80;
const INSET_PER_TILE = 0.08;
const CORNER_PER_TILE = 0.2;

export function FireBurst({ position, tileSize }: { position: Position; tileSize: number }) {
  const flames = [
    { tile: position, delay: 0 },
    ...adjacentPositions(position).map((tile) => ({ tile, delay: REACH_DELAY_MS })),
  ];
  const inset = tileSize * INSET_PER_TILE;
  return (
    <g>
      {flames.map(({ tile, delay }) => (
        <rect
          key={`${tile.column}-${tile.row}`}
          className={styles.flame}
          x={tile.column * tileSize + inset}
          y={tile.row * tileSize + inset}
          width={tileSize - 2 * inset}
          height={tileSize - 2 * inset}
          rx={tileSize * CORNER_PER_TILE}
          style={{ animationDelay: `${delay}ms` } as CSSProperties}
        />
      ))}
    </g>
  );
}
