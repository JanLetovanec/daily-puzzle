"use client";

import { useId, useRef, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { BOARD_COLUMNS, BOARD_ROWS, adjacentPositions, allPositions, samePosition, type Position } from "@/game/board";
import type { Monster, MonsterKind } from "@/game/monsters";
import { getUnit, tokensOnTile, unitAt, type PuzzleState } from "@/game/puzzle";
import { tilesWithStatus } from "@/game/statuses";
import type { StepCause } from "@/game/steps";
import {
  SHAKE,
  VANISH,
  decreased,
  useAnimateOnChange,
  useEnterAnimation,
  useExitAnimation,
  useStepMotion,
} from "./animations";
import styles from "./Board.module.css";
import { FireBurst } from "./FireBurst";
import { HERO_ICONS, MONSTER_ICONS } from "./icons";
import { TeleportCloud } from "./TeleportCloud";
import { HealthBadge, StatusMarks, TileTokenMarks, UnitTokenMarks } from "./TokenMarks";
import { usePresence, type Presence } from "./usePresence";
import { BURST_DURATION_MS, PUSH_DURATION_MS, STEP_DURATION_MS, TELEPORT_DURATION_MS } from "./useStepPlayback";

const TILE_SIZE = 100;
const UNIT_ICON_SIZE = TILE_SIZE * 0.53;
const BRICK_SIZE = TILE_SIZE / 2;
const BOARD_POSITIONS = allPositions();
const BRICK_OFFSETS = [
  { x: 0, y: 0 },
  { x: -BRICK_SIZE / 2, y: BRICK_SIZE / 2 },
  { x: BRICK_SIZE / 2, y: BRICK_SIZE / 2 },
];

function tileCentre({ column, row }: Position) {
  return {
    x: column * TILE_SIZE + TILE_SIZE / 2,
    y: row * TILE_SIZE + TILE_SIZE / 2,
  };
}

const TILE_ORIGIN: Position = { column: 0, row: 0 };

const UNIT_ICON_BOX = {
  x: tileCentre(TILE_ORIGIN).x - TILE_SIZE * 0.02 - UNIT_ICON_SIZE / 2,
  y: tileCentre(TILE_ORIGIN).y - TILE_SIZE * 0.1 - UNIT_ICON_SIZE / 2,
  width: UNIT_ICON_SIZE,
  height: UNIT_ICON_SIZE,
};

const SLIDE_CLASSES: Record<StepCause["kind"], string> = {
  walk: styles.unit,
  push: `${styles.unit} ${styles.shoved}`,
  shove: `${styles.unit} ${styles.shoved}`,
  teleport: `${styles.unit} ${styles.teleporting}`,
  blocked: styles.unit,
  pay: styles.unit,
  attack: styles.unit,
  effect: styles.unit,
  strike: styles.unit,
  burst: styles.unit,
};

function causedBy(unitId: string, cause: StepCause | undefined) {
  if (cause?.kind === "shove") {
    return cause.unitIds.includes(unitId) ? cause : undefined;
  }
  return cause && "unitId" in cause && cause.unitId === unitId ? cause : undefined;
}

function tileKey({ column, row }: Position) {
  return `${column}-${row}`;
}

function UnitOnTile({
  unitId,
  position,
  cause,
  children,
}: {
  unitId: string;
  position: Position;
  cause: StepCause | undefined;
  children: ReactNode;
}) {
  const motionRef = useRef<SVGGElement>(null);
  const ownCause = causedBy(unitId, cause);
  useStepMotion(motionRef, ownCause, position, TILE_SIZE, TELEPORT_DURATION_MS);
  const x = position.column * TILE_SIZE;
  const y = position.row * TILE_SIZE;
  return (
    <g className={SLIDE_CLASSES[ownCause?.kind ?? "walk"]} style={{ transform: `translate(${x}px, ${y}px)` }}>
      <g ref={motionRef} className={styles.scalesFromCentre}>
        {children}
      </g>
    </g>
  );
}

function isStruck(position: Position, cause: StepCause | undefined) {
  switch (cause?.kind) {
    case "strike":
      return samePosition(cause.target, position);
    case "burst":
      return adjacentPositions(cause.position).some((tile) => samePosition(tile, position));
    default:
      return false;
  }
}

function newlyStruck(previous: StepCause | undefined, next: StepCause | undefined) {
  return next !== undefined && next !== previous;
}

function StruckFigure({ position, cause, children }: { position: Position; cause: StepCause | undefined; children: ReactNode }) {
  const ref = useRef<SVGGElement>(null);
  useAnimateOnChange(ref, isStruck(position, cause) ? cause : undefined, newlyStruck, SHAKE);
  return <g ref={ref}>{children}</g>;
}

function MonsterFigure({ kind, hp }: { kind: MonsterKind; hp: number }) {
  const ref = useRef<SVGGElement>(null);
  const MonsterIcon = MONSTER_ICONS[kind];
  useAnimateOnChange(ref, hp, decreased, SHAKE);
  return (
    <g ref={ref}>
      <MonsterIcon className={styles.monster} {...UNIT_ICON_BOX} />
    </g>
  );
}

function monsterKey(monster: Monster) {
  return monster.id;
}

function MonsterOnTile({
  presence: { item: monster, key, phase },
  cause,
  onExited,
}: {
  presence: Presence<Monster>;
  cause: StepCause | undefined;
  onExited: (key: string) => void;
}) {
  const ref = useRef<SVGGElement>(null);
  useEnterAnimation(ref, phase);
  useExitAnimation(ref, phase, key, onExited, VANISH);
  const hp = phase === "leaving" ? 0 : monster.hp;
  return (
    <UnitOnTile unitId={monster.id} position={monster.position} cause={cause}>
      <g ref={ref} className={styles.scalesFromCentre}>
        <MonsterFigure kind={monster.kind} hp={hp} />
        <HealthBadge position={TILE_ORIGIN} tileSize={TILE_SIZE} hp={hp} />
        <StatusMarks position={TILE_ORIGIN} tileSize={TILE_SIZE} statuses={monster.statuses} belowHealth />
        <UnitTokenMarks position={TILE_ORIGIN} tileSize={TILE_SIZE} tokens={monster.tokens} />
      </g>
    </UnitOnTile>
  );
}

function BrickPattern({ id }: { id: string }) {
  return (
    <pattern id={id} width={BRICK_SIZE} height={BRICK_SIZE} patternUnits="userSpaceOnUse">
      {BRICK_OFFSETS.map(({ x, y }) => (
        <rect key={`${x}-${y}`} className={styles.wallBrick} x={x} y={y} width={BRICK_SIZE} height={BRICK_SIZE / 2} />
      ))}
    </pattern>
  );
}

const FOG_WISPS = [
  { height: 0.3, indent: 0.1 },
  { height: 0.55, indent: 0.2 },
  { height: 0.8, indent: 0.1 },
];

function FogGround({ position }: { position: Position }) {
  const x = position.column * TILE_SIZE;
  const y = position.row * TILE_SIZE;
  const wave = TILE_SIZE * 0.17;
  return (
    <g className={styles.fog}>
      <rect className={styles.fogMist} x={x} y={y} width={TILE_SIZE} height={TILE_SIZE} />
      {FOG_WISPS.map(({ height, indent }) => (
        <path
          key={height}
          className={styles.fogWisp}
          d={`M ${x + indent * TILE_SIZE} ${y + height * TILE_SIZE} q ${wave} ${-wave / 2} ${wave * 2} 0 t ${wave * 2} 0`}
        />
      ))}
    </g>
  );
}

const SLIPPERY_GLINTS = [
  { from: { x: 0.12, y: 0.42 }, to: { x: 0.42, y: 0.12 } },
  { from: { x: 0.22, y: 0.78 }, to: { x: 0.78, y: 0.22 } },
  { from: { x: 0.58, y: 0.88 }, to: { x: 0.88, y: 0.58 } },
];

function SlipperyGround({ position }: { position: Position }) {
  const x = position.column * TILE_SIZE;
  const y = position.row * TILE_SIZE;
  return (
    <g className={styles.slippery}>
      <rect className={styles.slipperyIce} x={x} y={y} width={TILE_SIZE} height={TILE_SIZE} />
      {SLIPPERY_GLINTS.map(({ from, to }) => (
        <path
          key={from.x}
          className={styles.slipperyGlint}
          d={`M ${x + from.x * TILE_SIZE} ${y + from.y * TILE_SIZE} L ${x + to.x * TILE_SIZE} ${y + to.y * TILE_SIZE}`}
        />
      ))}
    </g>
  );
}

const WALL_STONES = [
  { x: 0.06, y: 0.08, width: 0.52, height: 0.38 },
  { x: 0.64, y: 0.08, width: 0.3, height: 0.38 },
  { x: 0.06, y: 0.54, width: 0.3, height: 0.38 },
  { x: 0.42, y: 0.54, width: 0.52, height: 0.38 },
];

function WallGround({ position }: { position: Position }) {
  const x = position.column * TILE_SIZE;
  const y = position.row * TILE_SIZE;
  return (
    <g className={styles.stoneWall}>
      <rect className={styles.stoneWallMortar} x={x} y={y} width={TILE_SIZE} height={TILE_SIZE} />
      {WALL_STONES.map((stone) => (
        <rect
          key={`${stone.x}-${stone.y}`}
          className={styles.stoneWallStone}
          x={x + stone.x * TILE_SIZE}
          y={y + stone.y * TILE_SIZE}
          width={stone.width * TILE_SIZE}
          height={stone.height * TILE_SIZE}
          rx={TILE_SIZE * 0.08}
        />
      ))}
    </g>
  );
}

const OOZE_BUBBLES = [
  { x: 0.28, y: 0.3, radius: 0.09 },
  { x: 0.7, y: 0.42, radius: 0.12 },
  { x: 0.38, y: 0.74, radius: 0.07 },
];

function DarkOozeGround({ position }: { position: Position }) {
  const x = position.column * TILE_SIZE;
  const y = position.row * TILE_SIZE;
  return (
    <g className={styles.darkOoze}>
      <rect className={styles.darkOozeSlime} x={x} y={y} width={TILE_SIZE} height={TILE_SIZE} />
      {OOZE_BUBBLES.map((bubble) => (
        <circle
          key={bubble.x}
          className={styles.darkOozeBubble}
          cx={x + bubble.x * TILE_SIZE}
          cy={y + bubble.y * TILE_SIZE}
          r={bubble.radius * TILE_SIZE}
        />
      ))}
    </g>
  );
}

const GROUND_TEXTURES = { slippery: SlipperyGround, fog: FogGround, wall: WallGround, darkOoze: DarkOozeGround };

type GroundStatus = keyof typeof GROUND_TEXTURES;

const GROUND_STATUSES = Object.keys(GROUND_TEXTURES) as GroundStatus[];

function groundTiles(state: PuzzleState) {
  return BOARD_POSITIONS.flatMap((position) => {
    const statuses = GROUND_STATUSES.filter((status) =>
      state.tileStatuses.some((tile) => tile.status === status && samePosition(tile.position, position)),
    );
    return statuses.length > 0 ? [{ position, statuses }] : [];
  });
}

function TileGround({ position, statuses }: { position: Position; statuses: GroundStatus[] }) {
  const clipId = useId();
  const sliceWidth = TILE_SIZE / statuses.length;
  return statuses.map((status, index) => {
    const Ground = GROUND_TEXTURES[status];
    const sliceId = `${clipId}-${status}`;
    return (
      <g key={status}>
        <clipPath id={sliceId}>
          <rect
            x={position.column * TILE_SIZE + index * sliceWidth}
            y={position.row * TILE_SIZE}
            width={sliceWidth}
            height={TILE_SIZE}
          />
        </clipPath>
        <g clipPath={`url(#${sliceId})`}>
          <Ground position={position} />
        </g>
      </g>
    );
  });
}

type BoardProps = {
  state: PuzzleState;
  selectedTile?: Position;
  selectedUnitId?: string;
  targets?: Position[];
  fatalTargets?: Position[];
  cause?: StepCause;
  onTileClick: (position: Position) => void;
  onTileRightClick?: (position: Position) => void;
};

export function Board({
  state,
  selectedTile,
  selectedUnitId,
  targets = [],
  fatalTargets = [],
  cause,
  onTileClick,
  onTileRightClick,
}: BoardProps) {
  const boardClipId = useId();
  const brickPatternId = useId();
  const { heroes } = state;
  const monsters = usePresence(state.monsters, monsterKey);
  const rightClickHandler = (position: Position) =>
    onTileRightClick &&
    ((event: MouseEvent) => {
      event.preventDefault();
      onTileRightClick(position);
    });

  return (
    <svg
      className={styles.board}
      style={
        {
          "--step-duration": `${STEP_DURATION_MS}ms`,
          "--teleport-duration": `${TELEPORT_DURATION_MS}ms`,
          "--push-duration": `${PUSH_DURATION_MS}ms`,
          "--burst-duration": `${BURST_DURATION_MS}ms`,
        } as CSSProperties
      }
      viewBox={`0 0 ${BOARD_COLUMNS * TILE_SIZE} ${BOARD_ROWS * TILE_SIZE}`}
      role="grid"
      aria-label="Puzzle board"
    >
      <defs>
        <clipPath id={boardClipId}>
          <rect width={BOARD_COLUMNS * TILE_SIZE} height={BOARD_ROWS * TILE_SIZE} rx={TILE_SIZE * 0.08} />
        </clipPath>
        <BrickPattern id={brickPatternId} />
      </defs>
      <g clipPath={`url(#${boardClipId})`}>
        {BOARD_POSITIONS.map((position) => (
          <rect
            key={tileKey(position)}
            className={(position.column + position.row) % 2 === 0 ? styles.tileLight : styles.tileDark}
            x={position.column * TILE_SIZE}
            y={position.row * TILE_SIZE}
            width={TILE_SIZE}
            height={TILE_SIZE}
            data-column={position.column}
            data-row={position.row}
            onClick={() => onTileClick(position)}
            onContextMenu={rightClickHandler(position)}
          />
        ))}
        {tilesWithStatus(state, "hallowed").map((position) => (
          <rect
            key={`hallowed-${tileKey(position)}`}
            className={styles.hallowed}
            x={position.column * TILE_SIZE + 4}
            y={position.row * TILE_SIZE + 4}
            width={TILE_SIZE - 8}
            height={TILE_SIZE - 8}
            rx={TILE_SIZE * 0.08}
          />
        ))}
        {groundTiles(state).map(({ position, statuses }) => (
          <TileGround key={`ground-${tileKey(position)}`} position={position} statuses={statuses} />
        ))}
        {state.walls.map((wall) => (
          <rect
            key={`wall-${tileKey(wall)}`}
            className={styles.wall}
            fill={`url(#${brickPatternId})`}
            x={wall.column * TILE_SIZE}
            y={wall.row * TILE_SIZE}
            width={TILE_SIZE}
            height={TILE_SIZE}
            data-column={wall.column}
            data-row={wall.row}
            onClick={() => onTileClick(wall)}
            onContextMenu={rightClickHandler(wall)}
          />
        ))}
      </g>
      {selectedTile && (
        <rect
          className={styles.selectedTile}
          x={selectedTile.column * TILE_SIZE + 2}
          y={selectedTile.row * TILE_SIZE + 2}
          width={TILE_SIZE - 4}
          height={TILE_SIZE - 4}
        />
      )}
      {BOARD_POSITIONS.map((position) => (
        <TileTokenMarks
          key={`tokens-${tileKey(position)}`}
          position={position}
          tileSize={TILE_SIZE}
          tokens={tokensOnTile(state, position)}
          isOccupied={
            unitAt(state, position) !== undefined ||
            monsters.present.some(({ item }) => samePosition(item.position, position))
          }
        />
      ))}
      {heroes.map((hero) => {
        const HeroIcon = HERO_ICONS[hero.heroClass];
        return (
          <UnitOnTile key={hero.id} unitId={hero.id} position={hero.position} cause={cause}>
            <StruckFigure position={hero.position} cause={cause}>
              <HeroIcon className={hero.id === selectedUnitId ? styles.heroSelected : styles.hero} {...UNIT_ICON_BOX} />
            </StruckFigure>
            <UnitTokenMarks position={TILE_ORIGIN} tileSize={TILE_SIZE} tokens={hero.tokens} />
            <StatusMarks position={TILE_ORIGIN} tileSize={TILE_SIZE} statuses={hero.statuses} belowHealth={false} />
          </UnitOnTile>
        );
      })}
      {monsters.present.map((presence) => (
        <MonsterOnTile key={presence.key} presence={presence} cause={cause} onExited={monsters.finishLeaving} />
      ))}
      {tilesWithStatus(state, "fog").map((position) => (
        <rect
          key={`haze-${tileKey(position)}`}
          className={styles.fogHaze}
          x={position.column * TILE_SIZE}
          y={position.row * TILE_SIZE}
          width={TILE_SIZE}
          height={TILE_SIZE}
        />
      ))}
      {cause?.kind === "teleport" && (
        <TeleportCloud
          key={`${cause.unitId}-${cause.from.column}-${cause.from.row}`}
          from={cause.from}
          to={getUnit(state, cause.unitId).position}
          tileSize={TILE_SIZE}
        />
      )}
      {cause?.kind === "burst" && (
        <FireBurst key={`burst-${tileKey(cause.position)}`} position={cause.position} tileSize={TILE_SIZE} />
      )}
      {targets.map((target) => {
        const { x, y } = tileCentre(target);
        return (
          <circle
            key={`target-${tileKey(target)}`}
            className={fatalTargets.some((fatal) => samePosition(fatal, target)) ? styles.fatalTarget : styles.target}
            cx={x}
            cy={y}
            r={TILE_SIZE * 0.18}
          />
        );
      })}
    </svg>
  );
}
