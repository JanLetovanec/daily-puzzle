import { useState, type CSSProperties } from "react";
import type { Position } from "@/game/board";
import styles from "./TeleportCloud.module.css";

const PARTICLE_COLUMNS = 4;
const PARTICLE_ROWS = 3;
const COVERED_AREA_PER_TILE = 0.75;
const CELL_JITTER = 0.35;
const MIN_SIZE_PER_TILE = 0.22;
const SIZE_RANGE_PER_TILE = 0.14;
const MAX_SPIN_DEGREES = 70;
const MAX_DELAY_MS = 45;

type Particle = { x: number; y: number; size: number; fromX: number; fromY: number; spin: number; delay: number };

function between(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function burstOver({ column, row }: Position, tileSize: number): Particle[] {
  const area = tileSize * COVERED_AREA_PER_TILE;
  const cellWidth = area / PARTICLE_COLUMNS;
  const cellHeight = area / PARTICLE_ROWS;
  const centreX = column * tileSize + tileSize / 2;
  const centreY = row * tileSize + tileSize / 2;
  return Array.from({ length: PARTICLE_COLUMNS * PARTICLE_ROWS }, (_, index) => {
    const size = tileSize * between(MIN_SIZE_PER_TILE, MIN_SIZE_PER_TILE + SIZE_RANGE_PER_TILE);
    const cellColumn = index % PARTICLE_COLUMNS;
    const cellRow = Math.floor(index / PARTICLE_COLUMNS);
    const particleCentreX = centreX - area / 2 + (cellColumn + 0.5 + between(-CELL_JITTER, CELL_JITTER)) * cellWidth;
    const particleCentreY = centreY - area / 2 + (cellRow + 0.5 + between(-CELL_JITTER, CELL_JITTER)) * cellHeight;
    return {
      x: particleCentreX - size / 2,
      y: particleCentreY - size / 2,
      size,
      fromX: centreX - particleCentreX,
      fromY: centreY - particleCentreY,
      spin: between(-MAX_SPIN_DEGREES, MAX_SPIN_DEGREES),
      delay: between(0, MAX_DELAY_MS),
    };
  });
}

export function TeleportCloud({ from, to, tileSize }: { from: Position; to: Position; tileSize: number }) {
  const [particles] = useState(() => [...burstOver(from, tileSize), ...burstOver(to, tileSize)]);
  return (
    <g>
      {particles.map(({ x, y, size, fromX, fromY, spin, delay }, index) => (
        <rect
          key={index}
          className={styles.particle}
          x={x}
          y={y}
          width={size}
          height={size}
          rx={size * 0.12}
          style={
            {
              animationDelay: `${delay}ms`,
              "--from-x": `${fromX}px`,
              "--from-y": `${fromY}px`,
              "--spin": `${spin}deg`,
            } as CSSProperties
          }
        />
      ))}
    </g>
  );
}
