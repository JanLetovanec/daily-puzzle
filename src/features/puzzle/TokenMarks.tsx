import type { Position } from "@/game/board";
import type { StatusId } from "@/game/statuses";
import type { Token } from "@/game/tokens";
import { STATUS_ICONS } from "./icons";
import { TokenIcon } from "./TokenIcon";
import styles from "./TokenMarks.module.css";
import { useRef } from "react";
import {
  FADE_OUT,
  GROW_IN,
  POP,
  changed,
  decreased,
  gainedAny,
  useAnimateOnChange,
  useEnterAnimation,
  useExitAnimation,
} from "./animations";
import { usePresence, type Presence } from "./usePresence";

type Slot = { x: number; y: number };

const DIGIT_HEIGHT_PER_FONT_SIZE = 0.72;
const DIGIT_WIDTH_PER_FONT_SIZE = 0.6;
const COUNT_HEIGHT_PER_ICON = 0.8;
const COUNT_HALO_WIDTH = 1.5;
const COUNT_GAP = 1.5;
const TOKEN_GAP = 3;
const ROW_GAP = 6;
const TILE_MARGIN_PER_TILE = 0.06;
const TOKENS_PER_CENTRE_ROW = 2;
const MAX_CENTRE_ICON_PER_TILE = 0.22;
const MAX_FLOOR_ICON_PER_TILE = 0.18;

const BADGE_HEIGHT_PER_TILE = 0.25;
const BADGE_ICON_PER_TILE = 0.17;
const BADGE_PADDING = 3.5;
const BADGE_MARGIN = 3;
const MAX_UNIT_BADGES = 2;

const DIGIT_WIDTH_PER_ICON = (COUNT_HEIGHT_PER_ICON / DIGIT_HEIGHT_PER_FONT_SIZE) * DIGIT_WIDTH_PER_FONT_SIZE;

function countFontSize(iconSize: number) {
  return (iconSize * COUNT_HEIGHT_PER_ICON) / DIGIT_HEIGHT_PER_FONT_SIZE;
}

function countBaseline(centreY: number, iconSize: number) {
  return centreY + (iconSize * COUNT_HEIGHT_PER_ICON) / 2;
}

function digitCount(token: Token) {
  return String(token.count).length;
}

function countWidth(token: Token, iconSize: number) {
  return digitCount(token) * iconSize * DIGIT_WIDTH_PER_ICON;
}

function markWidth(token: Token, iconSize: number) {
  return iconSize + COUNT_GAP + countWidth(token, iconSize) + 2 * COUNT_HALO_WIDTH;
}

function rowWidth(tokens: Token[], iconSize: number) {
  return tokens.reduce((width, token) => width + markWidth(token, iconSize), 0) + TOKEN_GAP * (tokens.length - 1);
}

function largestIconFitting(tokens: Token[], availableWidth: number, maxIconSize: number) {
  const widthPerIconUnit = tokens.reduce((total, token) => total + 1 + digitCount(token) * DIGIT_WIDTH_PER_ICON, 0);
  return Math.min(maxIconSize, (availableWidth - rowWidth(tokens, 0)) / widthPerIconUnit);
}

function rowSlots(tokens: Token[], iconSize: number, left: number, y: number): Slot[] {
  let x = left;
  return tokens.map((token) => {
    const slot = { x: x + iconSize / 2, y };
    x += markWidth(token, iconSize) + TOKEN_GAP;
    return slot;
  });
}

function chunk(tokens: Token[], size: number) {
  return Array.from({ length: Math.ceil(tokens.length / size) }, (_, index) =>
    tokens.slice(index * size, (index + 1) * size),
  );
}

type Layout = { iconSize: number; slots: Slot[] };

function floorLayout(tokens: Token[], tileSize: number): Layout {
  const margin = tileSize * TILE_MARGIN_PER_TILE;
  const iconSize = largestIconFitting(tokens, tileSize - 2 * margin, tileSize * MAX_FLOOR_ICON_PER_TILE);
  return { iconSize, slots: rowSlots(tokens, iconSize, margin, tileSize - margin - iconSize / 2) };
}

function centreLayout(tokens: Token[], tileSize: number): Layout {
  const margin = tileSize * TILE_MARGIN_PER_TILE;
  const rows = chunk(tokens, TOKENS_PER_CENTRE_ROW);
  const iconSize = Math.min(
    ...rows.map((row) => largestIconFitting(row, tileSize - 2 * margin, tileSize * MAX_CENTRE_ICON_PER_TILE)),
  );
  const top = (tileSize - rows.length * iconSize - (rows.length - 1) * ROW_GAP) / 2;
  return {
    iconSize,
    slots: rows.flatMap((row, index) =>
      rowSlots(
        row,
        iconSize,
        (tileSize - rowWidth(row, iconSize)) / 2,
        top + index * (iconSize + ROW_GAP) + iconSize / 2,
      ),
    ),
  };
}

type TokenMarksProps = { position: Position; tileSize: number; tokens: Token[] };

function toBoard({ column, row }: Position, tileSize: number, slot: Slot) {
  return { x: column * tileSize + slot.x, y: row * tileSize + slot.y };
}

function tokenKey(token: Token) {
  return token.type;
}

function useTokenAnimations(mark: Presence<Token>, onExited: (key: string) => void) {
  const ref = useRef<SVGGElement>(null);
  useAnimateOnChange(ref, mark.item.count, changed, POP);
  useEnterAnimation(ref, mark.phase);
  useExitAnimation(ref, mark.phase, mark.key, onExited, FADE_OUT);
  return ref;
}

function TileTokenMark({
  x,
  y,
  size,
  mark,
  onExited,
}: Slot & { size: number; mark: Presence<Token>; onExited: (key: string) => void }) {
  const ref = useTokenAnimations(mark, onExited);
  const { item: token } = mark;
  return (
    <g ref={ref} className={styles.scalesFromCentre}>
      <TokenIcon type={token.type} x={x} y={y} size={size} />
      <text
        className={styles.count}
        x={x + size / 2 + COUNT_HALO_WIDTH + COUNT_GAP}
        y={countBaseline(y, size)}
        fontSize={countFontSize(size)}
      >
        {token.count}
      </text>
    </g>
  );
}

export function TileTokenMarks({
  position,
  tileSize,
  tokens,
  isOccupied,
}: TokenMarksProps & { isOccupied: boolean }) {
  const marks = usePresence(tokens, tokenKey);
  if (marks.present.length === 0) {
    return null;
  }
  const laidOut = marks.present.map(({ item }) => item);
  const { iconSize, slots } = isOccupied ? floorLayout(laidOut, tileSize) : centreLayout(laidOut, tileSize);
  return marks.present.map((mark, index) => (
    <TileTokenMark
      key={mark.key}
      {...toBoard(position, tileSize, slots[index])}
      size={iconSize}
      mark={mark}
      onExited={marks.finishLeaving}
    />
  ));
}

function OverflowBadge({ x, y, className, tileSize }: Slot & { className: string; tileSize: number }) {
  const height = tileSize * BADGE_HEIGHT_PER_TILE;
  const iconSize = tileSize * BADGE_ICON_PER_TILE;
  return (
    <g>
      <rect className={className} x={x} y={y} width={height} height={height} rx={height / 2} />
      <text
        className={styles.overflow}
        x={x + height / 2}
        y={countBaseline(y + height / 2, iconSize)}
        fontSize={countFontSize(iconSize)}
      >
        ?
      </text>
    </g>
  );
}

function UnitTokenBadge({
  x,
  y,
  height,
  iconSize,
  mark,
  onExited,
}: Slot & { height: number; iconSize: number; mark: Presence<Token>; onExited: (key: string) => void }) {
  const ref = useTokenAnimations(mark, onExited);
  const { item: token } = mark;
  const width = 2 * BADGE_PADDING + iconSize + COUNT_GAP + countWidth(token, iconSize);
  const left = x - width;
  const centreY = y + height / 2;
  const iconX = left + BADGE_PADDING + iconSize / 2;
  return (
    <g ref={ref} className={styles.scalesFromCentre}>
      <rect className={styles.badge} x={left} y={y} width={width} height={height} rx={height / 2} />
      <TokenIcon type={token.type} x={iconX} y={centreY} size={iconSize} />
      <text
        className={styles.badgeCount}
        x={iconX + iconSize / 2 + COUNT_GAP}
        y={countBaseline(centreY, iconSize)}
        fontSize={countFontSize(iconSize)}
      >
        {token.count}
      </text>
    </g>
  );
}

export function UnitTokenMarks({ position, tileSize, tokens }: TokenMarksProps) {
  const marks = usePresence(tokens, tokenKey, MAX_UNIT_BADGES);
  const height = tileSize * BADGE_HEIGHT_PER_TILE;
  const iconSize = tileSize * BADGE_ICON_PER_TILE;
  if (marks.present.length > MAX_UNIT_BADGES) {
    const corner = toBoard(position, tileSize, { x: tileSize - BADGE_MARGIN - height, y: BADGE_MARGIN });
    return <OverflowBadge {...corner} className={styles.badge} tileSize={tileSize} />;
  }
  return marks.present.map((mark, index) => (
    <UnitTokenBadge
      key={mark.key}
      {...toBoard(position, tileSize, {
        x: tileSize - BADGE_MARGIN,
        y: BADGE_MARGIN + index * (height + BADGE_MARGIN),
      })}
      height={height}
      iconSize={iconSize}
      mark={mark}
      onExited={marks.finishLeaving}
    />
  ));
}

export function StatusMarks({
  position,
  tileSize,
  statuses,
  belowHealth,
}: {
  position: Position;
  tileSize: number;
  statuses: StatusId[];
  belowHealth: boolean;
}) {
  const ref = useRef<SVGGElement>(null);
  useAnimateOnChange(ref, statuses, gainedAny, GROW_IN);
  if (statuses.length === 0) {
    return null;
  }
  const top = BADGE_MARGIN + (belowHealth ? tileSize * BADGE_HEIGHT_PER_TILE + BADGE_MARGIN : 0);
  const corner = toBoard(position, tileSize, { x: BADGE_MARGIN, y: top });
  const size = tileSize * BADGE_HEIGHT_PER_TILE;
  const iconSize = tileSize * BADGE_ICON_PER_TILE;
  const Icon = STATUS_ICONS[statuses[0]];
  return (
    <g ref={ref} className={styles.scalesFromCentre}>
      {statuses.length > 1 ? (
        <OverflowBadge {...corner} className={styles.statusBadge} tileSize={tileSize} />
      ) : (
        <>
          <rect className={styles.statusBadge} x={corner.x} y={corner.y} width={size} height={size} rx={size / 2} />
          <Icon
            className={styles.statusIcon}
            x={corner.x + (size - iconSize) / 2}
            y={corner.y + (size - iconSize) / 2}
            width={iconSize}
            height={iconSize}
          />
        </>
      )}
    </g>
  );
}

export function HealthBadge({ position, tileSize, hp }: { position: Position; tileSize: number; hp: number }) {
  const size = tileSize * BADGE_HEIGHT_PER_TILE;
  const digitSize = tileSize * BADGE_ICON_PER_TILE;
  const ref = useRef<SVGGElement>(null);
  useAnimateOnChange(ref, hp, decreased, POP);
  const { x, y } = toBoard(position, tileSize, { x: BADGE_MARGIN, y: BADGE_MARGIN });
  return (
    <g ref={ref} className={styles.scalesFromCentre}>
      <rect className={styles.health} x={x} y={y} width={size} height={size} rx={size / 2} />
      <text
        className={styles.overflow}
        x={x + size / 2}
        y={countBaseline(y + size / 2, digitSize)}
        fontSize={countFontSize(digitSize)}
      >
        {hp}
      </text>
    </g>
  );
}
